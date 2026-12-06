# Future modules and the path to production

SmartOrder sells features as per-restaurant modules. Three are implemented, and six more already exist in the data model as planned. The admin sees them under "U planu", and the server refuses to enable them until they are built.

## How a module plugs in

```mermaid
flowchart LR
  E["ModuleType enum<br/>prisma/schema.prisma"] --> R["IMPLEMENTED_MODULES<br/>src/features/auth/permissions.ts"]
  R --> T["Admin can toggle it<br/>(Moduli tab)"]
  R --> G["Guards: requireStaff({ module }),<br/>AREA_MODULE, requireAreaPage"]
  G --> UI["Screens and API routes<br/>check the module per request"]
  L["MODULE_LABEL<br/>src/lib/labels.ts"] --> T
```

To ship a planned module:

1. Build its schema, services, routes and screens. Gate every route with `staffRoute({ module: "X" })` or a service check, and gate pages with `requireAreaPage`.
2. Move it from `PLANNED_MODULES` to `IMPLEMENTED_MODULES`. The admin's switch appears automatically, and `assertModuleToggleAllowed` stops refusing it.
3. Add unit tests for its rules and an integration test proving that a restaurant without the module gets `MODULE_DISABLED`.

Because the module state is reloaded on every request, switching a module on or off takes effect immediately, with no deploy.

## Planned modules

| Module | What it adds | Main pieces |
| --- | --- | --- |
| `RESERVATIONS` (Rezervacije) | Guests book a table for a time slot; the waiter sees upcoming bookings on table cards | `Reservation` (table, time range, party size, contact, status), an availability check against opening hours, a public booking page per restaurant, reminders |
| `ADVANCED_ANALYTICS` (Napredna analitika) | Period comparisons, per-waiter and per-station preparation times, CSV/Excel export | Uses existing `OrderItem` timestamps (`startedAt`, `readyAt`, `deliveredAt`); materialised daily aggregates for speed |
| `MULTILINGUAL_MENU` (Višejezični meni) | Menu in Bosnian, English, German and more, chosen by the guest's browser | `ProductTranslation` / `CategoryTranslation` tables, a language switch on the guest menu, missing-translation warnings for managers |
| `PROMOTIONS` (Promocije) | Happy hour, combo deals, percentage or fixed discounts | `Promotion` rules (schedule, products, type); prices still computed on the server; snapshot of the discount on `OrderItem` and `Bill` |
| `FLOOR_PLAN` (Raspored sale) | Drag-and-drop floor layout instead of a grid of table cards | Table coordinates, shape and area; an SVG editor for managers; the waiter view renders the plan |
| `CUSTOMER_FEEDBACK` (Povratne informacije) | A short rating and comment after payment, visible to the manager | `Feedback` linked to the closed visit; one per visit; shown on the "Hvala na posjeti!" screen |

```mermaid
flowchart TB
  subgraph Now["Implemented"]
    C["CORE_ORDERING"]
    K["KITCHEN_DISPLAY"]
    B["BAR_DISPLAY"]
  end
  subgraph Next["Small, builds on existing data"]
    F["CUSTOMER_FEEDBACK"]
    A["ADVANCED_ANALYTICS"]
    M["MULTILINGUAL_MENU"]
  end
  subgraph Later["New workflows"]
    P["PROMOTIONS"]
    R["RESERVATIONS"]
    FP["FLOOR_PLAN"]
  end
  C --> F
  C --> A
  C --> M
  C --> P
  C --> R
  R --> FP
```

The suggested order starts with the modules that reuse data already captured. Feedback hangs off the closed visit, and analytics reads timestamps that are already recorded. Promotions are listed later even though they look simple, because they touch pricing, bills and analytics at once.

## Path to production

The prototype runs on one machine. Before putting it in front of real guests on the internet:

| Area | Today | Production |
| --- | --- | --- |
| Transport | HTTP on the LAN | HTTPS behind a reverse proxy (Caddy or nginx); HSTS |
| Live updates | Polling every 1.5 s | Server-sent events from PostgreSQL `LISTEN/NOTIFY` or a queue, behind the existing `useLiveQuery` (polling stays as a fallback) |
| Rate limiting | In process memory | Redis or the database, shared by all instances |
| File storage | Local disk | S3-compatible object storage with signed URLs |
| Database | Docker volume, no backups | Managed PostgreSQL with point-in-time recovery, or scheduled `pg_dump` |
| Auth | Auth.js beta, password only | Stable Auth.js release; TOTP for admins and managers; email-based password reset |
| Payments | Waiter confirms by hand | Card terminal integration; fiscal receipt printing as required by local law |
| Printing | Browser print of QR cards | Kitchen and bar ticket printers (ESC/POS) as an alternative to screens |
| Guest app | Responsive web | Installable PWA with offline menu caching |
| Observability | Console logs | Structured logs, error tracking, uptime and slow-query monitoring |
| Tenancy | Shared schema with composite keys | Unchanged. Add PostgreSQL row-level security as a further safety net. |
| Billing for SaaS | Subscriptions recorded by the admin | Automated invoicing and dunning; module access tied to the plan |

None of these changes the domain model or the screens. They replace infrastructure around the services, which already own all business rules.
