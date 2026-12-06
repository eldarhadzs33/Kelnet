# Security

SmartOrder is a prototype meant for a trusted local network. This document describes the controls that exist, what each one protects against, and what is still missing before the app could face the internet.

## Who can do what

```mermaid
flowchart LR
  subgraph Public
    Guest["Guest<br/>(QR device session)"]
    Anon["Anyone"]
  end
  subgraph Restaurant["One restaurant (tenant)"]
    Waiter
    Kitchen
    Bar
    Manager
  end
  Admin["Super admin<br/>(platform)"]

  Anon -->|"browse menu"| Menu["/r/[slug]/menu"]
  Guest -->|"order, call waiter, request bill<br/>for their own visit"| Visit["Own table visit"]
  Waiter -->|"approve, deliver, take payment"| Orders
  Kitchen -->|"KITCHEN items, if module on"| Orders
  Bar -->|"BAR items, if module on"| Orders
  Manager -->|"everything above + menu, tables,<br/>staff, settings, analytics"| Orders
  Admin -->|"restaurants, modules,<br/>subscriptions"| Platform["All tenants (metadata)"]
```

| Area | Roles | Module |
| --- | --- | --- |
| `/waiter`, `/api/staff/*` waiter actions | MANAGER, WAITER | CORE_ORDERING |
| `/kitchen`, kitchen board actions | MANAGER, KITCHEN | KITCHEN_DISPLAY |
| `/bar`, bar board actions | MANAGER, BAR | BAR_DISPLAY |
| `/manager`, `/api/manager/*` | MANAGER | none |
| `/admin`, `/api/admin/*` | super admin | none |

## Staff authentication

- **Passwords:** hashed with argon2id (`@node-rs/argon2`) and never stored or logged in plain text. For unknown emails, login still verifies against a real dummy hash, so response time does not reveal which accounts exist.
- **Brute force:** login allows 8 attempts per email per 5 minutes.
- **Sessions:** Auth.js v5 issues a signed JWT in an httpOnly, SameSite=Lax cookie that lasts at most 12 hours. `AUTH_SECRET` must be a long random value.
- **Re-validation:** the JWT only says who the user claims to be. `getAuthContext()` reloads the user, the active membership, the restaurant status and the enabled modules from the database on every request. Deactivating a user, a membership or a restaurant, or switching off a module, takes effect on the next request, without waiting for the token to expire.
- **Redirects after login:** `?next=` is honoured only when it points inside the user's own area. This prevents open redirects and keeps users out of other roles' screens.

## Tenant isolation

```mermaid
sequenceDiagram
  participant C as Client
  participant H as Route handler
  participant A as getAuthContext
  participant S as Service
  participant DB as PostgreSQL

  C->>H: PUT /api/manager/products/{id}
  H->>A: who is calling?
  A->>DB: user + active membership + restaurant ACTIVE + modules
  A-->>H: StaffContext { restaurantId from membership, role, modules }
  H->>S: updateProduct(ctx, id, body)
  S->>DB: WHERE id = {id} AND restaurantId = ctx.restaurantId
  DB-->>S: no row (belongs to another restaurant)
  S-->>C: 404 Not found
```

- **Where the tenant comes from:** the caller's restaurant always comes from their membership in the database. No endpoint accepts a `restaurantId` from the client.
- **Scoped queries:** every service query is filtered by that `restaurantId`. A record that belongs to another restaurant returns 404, so the caller does not learn that it exists.
- **Schema enforcement:** composite foreign keys `(id, restaurantId)` make cross-tenant references impossible at the schema level ([DATABASE.md](DATABASE.md#tenant-isolation-in-the-schema)).
- **Super admin scope:** the super admin manages restaurant records, modules and subscriptions, and does not operate restaurant orders.
- **Tests:** isolation is covered by `tests/integration/tenant-isolation.test.ts` and `tests/e2e/security.spec.ts`.

## Guest (customer) sessions

Guests do not have accounts. A table's QR code carries a random, unguessable `qrToken`.

1. **Scan:** scanning `/r/<slug>/table/<qrToken>` validates the token and opens the table visit, or joins it if it is already open.
2. **Session token:** a 32-byte random token is issued in an httpOnly, SameSite=Lax cookie `so_cs_<slug>`. The cookie is `Secure` when served over HTTPS. The database stores only its SHA-256 hash.
3. **What it allows:** the session lets that device order, call the waiter and request the bill, and only for its own visit.
4. **When it ends:** it stops working when the visit is paid and closed (all of its sessions are revoked), or when its TTL runs out (240 minutes by default, set per restaurant). After that the guest must scan again.
5. **Menu without a session:** browsing the menu needs no session, but ordering does. Scanning one restaurant's QR code gives no access to another restaurant.

Per-restaurant options (off by default in this prototype):

- **`requireWaiterOpen`:** the waiter must open the table before a scan can start a visit.
- **`requireTablePin`:** guests must enter the PIN shown on the waiter's screen. This stops someone who photographed a QR code from ordering from outside. PIN guesses are limited to 5 per table and IP address per 10 minutes.

Managers can rotate a table's QR token, which immediately invalidates printed and photographed codes.

## Abuse and consistency limits

| Limit | Default | Where |
| --- | --- | --- |
| Table scans | 30 per minute per IP | `joinTable` |
| Order submissions | 6 per minute per guest session | `submitCustomerOrder` |
| Orders waiting for approval | 3 per guest session | restaurant setting |
| Quantity per line | 20 | restaurant setting |
| Order value | 500,00 KM | restaurant setting |
| Waiter calls and bill requests | 5 per minute, one open at a time, 60 s cooldown | `service-request.service` |
| Uploads | 30 per minute per user, 3 MB, JPEG/PNG/WebP checked by file signature | `/api/manager/uploads` |

- **Prices** are always taken from the database at order time. A client-sent price is never used. Unavailable or archived products are rejected.
- **Idempotency:** each order carries a client-generated `idempotencyKey`. A retried or double-tapped submit returns the same order instead of creating a second one, even when both requests arrive at the same moment.
- **Payment** runs as one transaction with row locks and a conditional update, and the payment row is unique per bill. Two simultaneous confirmations produce one payment and one `409 ALREADY_PAID`. The waiter's screen sends the total it showed. If an order changed in the meantime, the confirmation is refused, so nobody is charged an amount they did not see.
- **State machines:** order and item status changes go through explicit transition tables. An invalid change returns `409 INVALID_TRANSITION`.

## Web protections

- **Cross-site requests:** mutating API requests must carry an `Origin` header that matches the host, or no Origin at all (non-browser clients). Cookies are SameSite=Lax.
- **Input validation:** every request body and query is parsed with zod. Invalid input returns 422 with field errors.
- **Errors:** errors map to stable codes (`FORBIDDEN`, `SESSION_EXPIRED`, …). Unexpected errors are logged on the server and return a generic 500 without stack traces.
- **Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that denies camera, microphone and geolocation. The `X-Powered-By` header is off.
- **Uploaded files:** files are stored under `storage/uploads/<restaurantId>/<uuid>.<ext>` and served by `/api/files/...`. That route accepts only generated UUID file names, which prevents path traversal.
- **Cache-Control:** `no-store` on API responses. Staff pages are rendered per request.

## Audit trail

`AuditLog` records the actor, restaurant, action, entity and metadata for sensitive actions:

- **Restaurants and platform:** restaurant creation, edits and activation; module and subscription changes; platform and restaurant settings.
- **Staff:** creation, edits and password resets.
- **Menu:** price changes, product and category archiving, availability changes.
- **Tables:** QR rotation, PIN regeneration, closing empty visits.
- **Orders and payments:** order rejection and cancellation, and payments.

Admins see the trail on each restaurant's "Aktivnost" tab.

## Demo mode

When `NODE_ENV=development` or `DEMO_MODE=true`, the landing page shows demo account emails, the shared password and real QR codes of free tables. The login page can prefill demo accounts, but it still signs in through the normal login form. **Turn `DEMO_MODE` off for anything other than a demo**, because table QR tokens are secrets. The demo accounts and the password `SmartOrder123!` exist only in the seed.

## Before going beyond a trusted network

| Gap | Why it matters | Fix |
| --- | --- | --- |
| No HTTPS | Cookies and passwords travel in clear text over Wi-Fi | TLS reverse proxy (Caddy or nginx). Cookies become `Secure` automatically. |
| In-memory rate limits | Reset on restart and not shared between processes | Redis or a database-backed limiter |
| Local disk uploads | Not replicated or backed up | Object storage |
| Auth.js v5 beta | API may still change | Pin and track releases, or move to the stable line when it ships |
| Demo seed accounts | Known password | Do not seed production. Create the admin through a one-off script. |
| No CSP | Defence in depth against XSS | Add a Content-Security-Policy with nonces in `proxy.ts` |
| No 2FA for admins | Single factor | TOTP for super admin and managers |
| No backups | Data loss | Scheduled `pg_dump` or managed Postgres |
