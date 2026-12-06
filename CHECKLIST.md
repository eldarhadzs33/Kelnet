# Development checklist

Status against the SmartOrder specification. `[x]` means implemented and verified, either by an automated test (named) or by running the app and inspecting the screen. Last full verification: 05.12.2026.

## Phases (spec §24)

- [x] **1. Initialise:** Next.js 16.5, dependencies, Docker Compose with PostgreSQL 17, `.env.example`, git repository
- [x] **2. Data and auth:** Prisma schema and migration, idempotent seed, Auth.js credentials login, server-side authorization and tenant isolation
- [x] **3. Design system:** tokens, Geist, status colours with icons and labels, shared layouts (dashboard shell, staff header, customer shell), empty, loading and error states
- [x] **4. Customer:** QR join, menu, cart, idempotent order submission, tracking timeline
- [x] **5. Waiter:** dashboard, table grid, table detail, manual orders, approvals, delivery
- [x] **6. Kitchen and bar:** shared preparation board, station routing, availability, history
- [x] **7. Billing:** waiter calls, bill requests with payment method, transactional payment, table release
- [x] **8. Manager:** overview, analytics, orders, menu with uploads, tables and QR codes, staff, settings
- [x] **9. Super admin:** overview, restaurants (create, edit, deactivate), modules, subscriptions, platform settings, activity log
- [x] **10. Hardening:** live polling, rate limits, idempotency, audit log, unit, integration and end-to-end tests
- [x] **11. Finish:** app inspected on mobile, tablet and desktop; issues fixed; README and docs written

## Definition of done (spec §25)

- [x] PostgreSQL runs in Docker (`docker compose up -d`, healthcheck reports healthy)
- [x] Migrations work (`npm run db:deploy`; the test harness applies them to fresh databases)
- [x] The seed works and is idempotent (run repeatedly; row counts unchanged)
- [x] All six interfaces work: customer, waiter, kitchen, bar, manager, super admin
- [x] Both demo restaurants work: Café Central with kitchen and bar, Urban Lounge waiter-only (`full-flow.spec.ts`, `waiter-only.spec.ts`)
- [x] Tenant isolation (`tenant-isolation.test.ts`, `security.spec.ts`)
- [x] Customer QR ordering, waiter approval, kitchen and bar routing, preparation status sync, customer tracking (`full-flow.spec.ts`)
- [x] Waiter assistance requests (`guest-requests.spec.ts`)
- [x] Bill request with payment method selection; payment confirmation and table release (`full-flow.spec.ts`)
- [x] Manager menu and table management (`manager.spec.ts`)
- [x] Super admin restaurant management (`admin.spec.ts`)
- [x] Kitchen and bar modules work independently (`modules-and-guards.test.ts`, `admin.spec.ts`)
- [x] Data survives an app restart and a database container restart (checked with `docker compose restart postgres`)
- [x] Responsive on mobile (390 px), tablet (820 px) and desktop (1280–1440 px), checked with screenshots
- [x] `npm run typecheck` passes
- [x] `npm run lint` passes
- [x] `npm run build` passes without warnings
- [x] Critical automated tests pass (unit 96, integration 30, end-to-end 9)
- [x] Setup and demo instructions: [README.md](README.md), [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md)

## Functional requirements

### Customer (§7)

- [x] QR code carries restaurant slug and a secret table token; the token is not kept in the address bar after joining
- [x] Menu: logo, name, table number, sticky category chips, photos, descriptions, KM prices, search, "Popularno" and "Nedostupno" badges, cart indicator
- [x] Unavailable products cannot be ordered (server-checked)
- [x] Cart: add, remove, change quantity, note per line, order note, total, submit
- [x] Prices computed on the server; duplicate submissions prevented by idempotency key
- [x] Tracking: Narudžba poslana, prihvaćena, U pripremi, Spremna, Dostavljena, Odbijena, Otkazana, with the reason shown
- [x] Additional orders in the same visit share one bill (`guest-requests.spec.ts`)
- [x] "Pozovi konobara" with reasons (Dodatna narudžba, Pitanje o meniju, Potrebna pomoć, Ostalo) and duplicate prevention
- [x] "Zatraži račun" asks Gotovina or Kartica and shows the live total; no online payment, no card data, no split bills
- [x] After payment the old session cannot order (`security.spec.ts`)

### Waiter (§8)

- [x] Counters: new, in preparation, ready, calls, bill requests, free tables, occupied tables, delivered today
- [x] Table grid with colour, icon and text label for each status: free, occupied, new order, in preparation, ready, bill requested
- [x] Card: number, status, active orders, bill total, time since last activity, request badges
- [x] Accept, reject with reason, items and notes, manual orders, add to an open visit, station progress, deliver, previous orders, resolve requests
- [x] Nothing reaches a station before approval
- [x] Bill: full bill, requested method preselected, transactional confirmation, duplicate-safe, table released
- [x] Persistent request list, counters, highlighted cards, toasts. No sound notifications (excluded by the spec).

### Kitchen and bar (§9, §10)

- [x] Board with columns Nove, U pripremi, Spremno, elapsed time with colour escalation, other station's progress
- [x] Start, per-item ready, all ready; history; availability of own station's products
- [x] Each screen sees only its own station's items; kitchen and bar progress independently

### Manager (§11)

- [x] Overview KPIs from paid bills only; analytics (daily, weekly, payment split, top products, hourly) with table views
- [x] Orders list with filters and DD.MM.YYYY date pickers
- [x] Menu: categories (create, edit, reorder, archive), products (create, edit, archive, photo upload, availability, popular, station)
- [x] Tables: create, edit, capacity, active flag, QR preview, PNG download, print one or all cards, rotate code
- [x] Staff: create, edit role, deactivate, reset password
- [x] Settings: branding, logo, hours, ordering switch, access mode (waiter-open and PIN, both off by default), limits; modules and subscription shown read-only with platform support contact

### Super admin (§12)

- [x] Overview: restaurants, monthly subscription revenue, completed orders, subscriptions needing attention, new restaurants
- [x] Create a restaurant with slug, screens, subscription and first manager; edit details, logo, colours; activate or deactivate
- [x] Modules: implemented ones toggle; planned ones listed and refused by the server
- [x] Subscriptions list and editor; platform settings (name, support email, default price and trial)
- [x] Activity log per restaurant

### Sync, security, UX (§15–§18)

- [x] Polling at 1.5 s for operational screens, paused in background tabs, full snapshots, transport isolated in `src/lib/live`
- [x] Optimistic updates only for availability and item status, with rollback
- [x] argon2id hashing, DB-validated sessions, role and module checks, tenant isolation, same-origin check, zod validation
- [x] Expiring guest sessions (hashed tokens), revoked when the visit closes; optional waiter-open and PIN modes
- [x] Rate limits, maximum quantity and value, pending-order cap, request dedup and cooldown, transition validation, audit log
- [x] Bosnian UI, KM, 24-hour time, DD.MM.YYYY, Europe/Sarajevo
- [x] Demo landing page with restaurant switcher, real table QR codes, staff logins, LAN address QR

### Tests and docs (§21, §22)

- [x] Unit: totals, quantity validation, transitions, routing, readiness, bill total, payment confirmation, module permissions, tenant authorization, session expiry
- [x] End-to-end: every scenario listed in §21, in separate browser contexts per device
- [x] README with every section §22 asks for; ARCHITECTURE, DATABASE, SECURITY, DEMO_GUIDE, FUTURE_MODULES
- [x] Mermaid diagrams: system architecture, ER diagram, ordering flow, kitchen and bar routing, billing flow, multi-tenancy (all 13 diagrams parse and render)

### Excluded features (§23), confirmed absent

- [x] No reservations (planned module only), online payments, split bills, fiscal printing, accounting, inventory, native apps, delivery, AI, loyalty, floor-plan editor, sound notifications, hosting setup, paid services, Kubernetes or microservices

## Decisions taken where the spec left room

| Topic | Decision | Why |
| --- | --- | --- |
| Table access | A scan opens the visit by default. Waiter-open and PIN modes exist per restaurant but are off. | The product owner asked for plain QR ordering for now. |
| API style | Route handlers for every mutation, not server actions | One URL, schema and error format per operation, so tests can call it directly |
| Live updates | Polling (1.5 s) behind one hook | Reliable on a LAN with no extra infrastructure; can be swapped for SSE |
| Money | Integer minor units everywhere | No rounding errors |
| Tenant safety | Composite `(id, restaurantId)` foreign keys in addition to scoped queries | The database rejects cross-tenant links even if a query is wrong |
| Timestamps | Postgres sessions pinned to UTC for the Prisma pg adapter | The adapter assumes UTC; without it, stored instants shift by the server's offset |
| Database port | 5434 on the host | 5433 was already taken on the development machine |
| Product photos | Downloaded once, bundled, credited | The demo runs offline |
| Guest cookie | `Secure` only over HTTPS | Phones on the LAN use plain HTTP |
| Test databases | Separate `_test` and `_e2e` databases, emptied by the harness | Never touches development data; name guard prevents accidents |
| Versions | Next.js 16.5, Prisma 7.10, Auth.js 5 beta | Current stable Next.js and Prisma; Auth.js v5 is the App Router line, still labelled beta |
