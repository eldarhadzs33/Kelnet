# Architecture

SmartOrder is a modular monolith: one Next.js 16 application (App Router, TypeScript strict) with a PostgreSQL database accessed through Prisma 7. It runs on one machine and serves every device on the local network.

## Layers

```mermaid
flowchart TB
  subgraph Browser
    P["Pages and client components<br/>src/app, src/components"]
    Q["TanStack Query + useLiveQuery<br/>src/lib/live"]
    Z["Zustand cart<br/>src/stores"]
  end
  subgraph Server["Next.js server (Node.js)"]
    PX["proxy.ts<br/>coarse redirect to /login"]
    L["Layouts and pages<br/>requireAreaPage / requireAdminPage"]
    H["Route handlers src/app/api<br/>staffRoute, adminRoute, publicRoute"]
    A["Authorization<br/>src/server/authorization"]
    S["Services<br/>src/server/services"]
    D["Domain rules + zod schemas<br/>src/features"]
  end
  DB[("PostgreSQL 17")]

  P --> Q --> H
  P --> L
  PX --> L
  L --> A
  H --> A
  H --> S
  S --> D
  S --> DB
  A --> DB
```

| Layer | Responsibility |
| --- | --- |
| `src/app/**/page.tsx`, `layout.tsx` | Thin server components. They authenticate, check the role and module, then render a client component. |
| `src/app/api/**/route.ts` | The only write path. Each handler is wrapped by `staffRoute`, `adminRoute` or `publicRoute` (`src/server/http/handler.ts`). The wrapper checks the request origin, resolves the caller, maps `AppError` codes to HTTP statuses and sets `Cache-Control: no-store`. |
| `src/server/authorization` | `getAuthContext()` reads the Auth.js session, then loads the user, the active membership, the restaurant status and enabled modules from the database on every request. The tenant (`restaurantId`) always comes from the membership, never from the client. |
| `src/server/services` | All business logic, transactions and audit entries. Every query is filtered by the caller's `restaurantId`. |
| `src/features/*` | Pure functions (state machines, pricing, routing, bill totals) and zod input schemas. Unit-tested without a database. |
| `src/lib` | Shared client and server helpers: money in minor units, Europe/Sarajevo time formatting, labels, the API client and the live polling hook. |

Route handlers are used instead of server actions so that every mutation has one explicit URL, one validation schema and one error format, and so that tests can call them directly.

## Request flow: a guest places an order

```mermaid
sequenceDiagram
  autonumber
  participant G as Guest phone
  participant QR as /r/[slug]/table/[qrToken]
  participant API as POST /api/r/[slug]/orders
  participant S as order.service
  participant DB as PostgreSQL
  participant W as Waiter screen

  G->>QR: scan QR code
  QR->>DB: validate token, open or join the visit, create CustomerSession
  QR-->>G: 303 to /menu, httpOnly cookie so_cs_<slug>
  G->>API: {idempotencyKey, items}
  API->>S: requireCustomer(cookie), then submitCustomerOrder
  S->>DB: same key already used? return that order
  S->>DB: load products, check availability and limits, price on server
  S->>DB: transaction: order number, Order + OrderItems (PENDING), history
  S-->>G: order id and number
  loop every 1.5 s
    W->>DB: GET /api/staff/waiter/overview
  end
  W-->>W: new order badge, request list, toast
```

## Order lifecycle

Order status is never set directly by the kitchen or bar. They change item statuses, and `deriveOrderStatus()` computes the order status from its items. An order becomes READY only when every station has finished.

```mermaid
stateDiagram-v2
  [*] --> PENDING: guest submits
  PENDING --> ACCEPTED: waiter accepts (items routed to stations)
  PENDING --> REJECTED: waiter rejects with a reason
  PENDING --> CANCELLED: guest withdraws
  ACCEPTED --> IN_PREPARATION: a station starts or finishes an item
  ACCEPTED --> READY: all items marked ready at once
  IN_PREPARATION --> READY: every item ready
  READY --> DELIVERED: waiter delivers
  ACCEPTED --> CANCELLED: waiter cancels
  IN_PREPARATION --> CANCELLED: waiter cancels
  READY --> CANCELLED: waiter cancels
  DELIVERED --> [*]
  REJECTED --> [*]
  CANCELLED --> [*]
```

Item statuses: `PENDING → QUEUED → IN_PROGRESS → READY → DELIVERED`, or `CANCELLED`. Every order change writes a row to `OrderStatusHistory` with the actor.

### Routing to stations

When an order is accepted, each item is routed by `resolveStation()`:

```mermaid
flowchart LR
  I["Product station"] --> K{"KITCHEN and<br/>kitchen module on?"}
  K -- yes --> KS["Kitchen board"]
  K -- no --> B{"BAR and<br/>bar module on?"}
  B -- yes --> BS["Bar board"]
  B -- no --> WS["Waiter prepares<br/>(Moje stavke spremne)"]
```

Urban Lounge has neither module enabled, so all of its items go to the waiter. If an admin turns a module off while items are still open there, the waiter takes them over. The items keep their station, but the waiter may now mark them ready, while kitchen or bar staff can no longer act on them. Items accepted afterwards are routed to the waiter.

## Visit, bill and payment

```mermaid
sequenceDiagram
  participant G as Guest
  participant W as Waiter
  participant S as billing.service
  participant DB as PostgreSQL

  G->>S: Zatraži račun (CASH or CARD)
  S->>DB: Bill: OPEN to PAYMENT_REQUESTED, open BILL service request
  W->>S: Potvrdi plaćanje {method, expectedTotalMinor}
  S->>DB: BEGIN, lock bill and visit rows
  S->>DB: every billable order delivered? total unchanged?
  S->>DB: UPDATE Bill SET PAID WHERE status IN (OPEN, PAYMENT_REQUESTED)
  S->>DB: INSERT Payment (unique per bill)
  S->>DB: close visit, free table, revoke guest sessions, resolve requests
  S->>DB: COMMIT
  S-->>W: paid. A second confirmation gets 409 ALREADY_PAID.
```

A visit (`TableSession`) is opened by the first scan, or by a waiter when the restaurant requires it. It ends only through payment, or through "close empty visit" when nothing was ordered. Several phones can join the same visit, and they share its orders and bill.

## Live updates

`useLiveQuery` (`src/lib/live/use-live-query.ts`) polls snapshot endpoints:

- Waiter, kitchen, bar and guest tracking screens poll every `NEXT_PUBLIC_POLL_INTERVAL_MS` (1.5 s by default). Management screens poll every 10 s or more.
- Polling pauses while the tab is hidden and resumes on focus and on reconnect.
- Each response is the full current state, so a dropped connection heals on the next poll.
- Optimistic updates are limited to safe toggles (product availability, item status) and roll back on error.

The transport lives in one module. Moving to server-sent events means replacing the poll with an event stream that calls `queryClient.invalidateQueries`. No screen has to change.

## Rendering and caching

- `cacheComponents` is off: every screen is per user and reads live database state, so there is no static shell worth caching.
- Pages that read the database call `connection()` or read the session, which makes them dynamic.
- `proxy.ts` (Next 16's replacement for middleware) only redirects visitors without a session cookie away from staff areas. Every layout and handler re-checks access.

## Time and money

- Money is stored as integer minor units (`priceMinor`, `totalMinor`) and formatted as `12,50 KM`.
- Timestamps are `timestamptz`. `@prisma/adapter-pg` sends and parses them as UTC wall-clock text, so every app connection pins the Postgres session to UTC (`src/server/pg-session.ts`). Without this, a server running in Europe/Sarajevo silently stores every instant one hour early. `tests/integration/timestamps.test.ts` guards against it.
- Display formatting uses `date-fns` with `@date-fns/tz` in Europe/Sarajevo: `dd.MM.yyyy` and 24-hour `HH:mm`.

## Multi-tenancy

All restaurants share one application and one database schema. Isolation comes from three independent layers, so a single missed filter cannot leak another restaurant's data.

```mermaid
flowchart TB
  subgraph Clients
    CG["Café Central devices<br/>guests, waiter, kitchen, bar, manager"]
    UG["Urban Lounge devices<br/>guests, waiter, manager"]
    AD["Super admin"]
  end

  subgraph App["One Next.js app"]
    direction TB
    AUTH["1. Context<br/>restaurantId from the DB membership<br/>(staff) or the QR session (guest)"]
    SVC["2. Services<br/>every query: WHERE restaurantId = ctx.restaurantId"]
  end

  subgraph DB["One PostgreSQL schema"]
    direction LR
    RC[("Café Central rows")]
    RU[("Urban Lounge rows")]
    FK["3. Composite keys (id, restaurantId)<br/>a row can only reference rows<br/>of the same restaurant"]
  end

  CG --> AUTH
  UG --> AUTH
  AD -->|"restaurant records, modules,<br/>subscriptions only"| SVC
  AUTH --> SVC
  SVC --> RC
  SVC --> RU
  FK -.- RC
  FK -.- RU
```

- **Per-tenant data:** branding (colours, logo), opening hours, ordering rules and limits live in `RestaurantSettings`, and feature flags live in `RestaurantModule`.
- **Guests:** a guest's QR session belongs to one restaurant (cookie `so_cs_<slug>`) and cannot be used at another.
- **Staff:** staff sessions resolve to exactly one active membership.
- **Deactivation:** a deactivated restaurant (`status = INACTIVE`) stops guest ordering and staff sign-in on the next request.

## Modules

`RestaurantModule` rows act as per-tenant feature flags:

| Module | Status | Effect |
| --- | --- | --- |
| `CORE_ORDERING` | implemented | QR menu, orders, waiter screen, bills |
| `KITCHEN_DISPLAY` | implemented | Kitchen board; KITCHEN products route there |
| `BAR_DISPLAY` | implemented | Bar board; BAR products route there |
| `RESERVATIONS`, `ADVANCED_ANALYTICS`, `MULTILINGUAL_MENU`, `PROMOTIONS`, `FLOOR_PLAN`, `CUSTOMER_FEEDBACK` | planned | Listed under "U planu". The server refuses to enable them. |

Modules are checked on the server: in `requireStaff({ module })`, in `requireAreaPage`, and in services such as station routing and station actions.

## Testing

| Suite | Scope | Database |
| --- | --- | --- |
| `tests/unit` | State machines, pricing, routing, bill totals, permissions, sessions, rate limiter, money and time | none |
| `tests/integration` | Services end to end: order flow, idempotency, payment races, tenant isolation, modules, timestamps | `smartorder_test` |
| `tests/e2e` | Playwright on a production build with separate browser contexts per device | `smartorder_e2e` |

The test harness (`tests/support/test-db.ts`) migrates, empties and seeds its database before each run. It refuses any database whose name does not end in `_test` or `_e2e`.
