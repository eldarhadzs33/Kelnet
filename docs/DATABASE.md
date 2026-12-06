# Database

PostgreSQL 17 runs in Docker (`docker-compose.yml`, named volume `smartorder_pgdata`). The schema lives in `prisma/schema.prisma`, and migrations live in `prisma/migrations`. The app connects through Prisma 7 with `@prisma/adapter-pg`.

| Database | Used by |
| --- | --- |
| `smartorder` | `npm run dev` / `npm run start` |
| `smartorder_test` | `npm run test:integration` |
| `smartorder_e2e` | `npm run test:e2e` |

The two test databases are created by `docker/initdb/01-extra-dbs.sql` the first time the volume starts.

## Entity relationships

```mermaid
erDiagram
  Restaurant ||--|| RestaurantSettings : has
  Restaurant ||--o{ RestaurantModule : "feature flags"
  Restaurant ||--o| Subscription : has
  Restaurant ||--o{ RestaurantMembership : employs
  User ||--o{ RestaurantMembership : "works at"
  Restaurant ||--o{ Category : has
  Category ||--o{ Product : contains
  Restaurant ||--o{ Table : has
  Table ||--o{ TableSession : "visits"
  TableSession ||--o{ CustomerSession : "guest devices"
  TableSession ||--o{ Order : has
  TableSession ||--|| Bill : has
  Bill ||--o| Payment : "paid by"
  Order ||--o{ OrderItem : contains
  Product ||--o{ OrderItem : "ordered as"
  Order ||--o{ OrderStatusHistory : "changes"
  TableSession ||--o{ ServiceRequest : "waiter calls, bill requests"
  Restaurant ||--o{ AuditLog : "staff actions"

  Restaurant {
    uuid id PK
    string slug UK
    string name
    enum status "ACTIVE | INACTIVE"
    int orderCounter "next order number"
  }
  Table {
    uuid id PK
    uuid restaurantId FK
    int number "unique per restaurant"
    string qrToken UK "secret in the QR code"
    bool active
  }
  TableSession {
    uuid id PK
    uuid tableId FK
    enum status "OPEN | CLOSED"
    uuid activeTableKey UK "= tableId while OPEN"
  }
  CustomerSession {
    uuid id PK
    string tokenHash UK "SHA-256 of the cookie"
    timestamptz expiresAt
    timestamptz revokedAt
  }
  Order {
    uuid id PK
    int orderNumber "unique per restaurant"
    uuid idempotencyKey "unique per restaurant"
    enum status
    int totalMinor
  }
  OrderItem {
    uuid id PK
    string productName "snapshot"
    int unitPriceMinor "snapshot"
    enum station "KITCHEN | BAR | WAITER"
    enum status
  }
  Bill {
    uuid id PK
    uuid tableSessionId UK
    enum status "OPEN | PAYMENT_REQUESTED | PAID | CANCELLED"
    int totalMinor
  }
  Payment {
    uuid id PK
    uuid billId UK
    enum method "CASH | CARD"
    int amountMinor
  }
```

`User` is global: one account can, in principle, belong to several restaurants through `RestaurantMembership`, and the role is stored on the membership. The super admin is a `User` with `isSuperAdmin = true` and no membership. `PlatformSettings` is a single row (`id = 1`).

## Tenant isolation in the schema

Every tenant table carries `restaurantId`, and its rows are unique as `(id, restaurantId)`. Child rows point at their parent through both columns:

```prisma
model Product {
  category Category @relation(fields: [categoryId, restaurantId], references: [id, restaurantId])
  @@unique([id, restaurantId])
}
```

So the database itself refuses a product in another restaurant's category, an order item for another restaurant's product, a bill for another restaurant's visit, and so on. Services still filter every query by the caller's `restaurantId`, and the composite keys are the second line of defence.

Composite references used: Product to Category, TableSession to Table, CustomerSession / Order / ServiceRequest / Bill to TableSession, OrderItem to Order and Product, Payment to Bill.

## Invariants enforced by constraints

| Rule | Constraint |
| --- | --- |
| One open visit per table | `TableSession.activeTableKey` is unique. It is set to the table id while the visit is OPEN and cleared on close. This behaves like a partial unique index without migration drift. |
| No duplicate order from a retried submit | `Order @@unique([restaurantId, idempotencyKey])` |
| Order numbers never repeat within a restaurant | `Order @@unique([restaurantId, orderNumber])`, taken from `Restaurant.orderCounter` (atomic increment) inside the order transaction |
| One bill per visit | `Bill.tableSessionId` is unique |
| A bill is paid at most once | `Payment.billId` is unique, together with a conditional `UPDATE … WHERE status IN ('OPEN','PAYMENT_REQUESTED')` |
| No duplicate open waiter call or bill request | `ServiceRequest.openKey` is unique. It is set to `tableSessionId:type` while OPEN and cleared on resolve. |
| Table numbers and slugs are unique within a restaurant | `Table @@unique([restaurantId, number])`, `Category` / `Product @@unique([restaurantId, slug])` |
| A QR code identifies exactly one table | `Table.qrToken` is unique. Rotating it invalidates printed codes. |
| A guest cookie maps to exactly one session | `CustomerSession.tokenHash` is unique. The raw token is never stored. |

## History is preserved

- `OrderItem` copies `productName`, `unitPriceMinor`, `station` and `lineTotalMinor` when the order is placed. Later price or name changes do not alter past orders, bills or analytics.
- Products and categories are archived (`archivedAt`), never deleted.
- `OrderStatusHistory` records every order transition with the actor (customer, staff user or system).
- `AuditLog` records sensitive staff and admin actions, such as price changes, staff and password changes, module and subscription changes, QR rotation, rejections, cancellations and payments.

## Money and time

- **Money:** all amounts are integers in minor units (fening): `priceMinor`, `totalMinor`, `monthlyPriceMinor`. They are formatted as `12,50 KM`. There are no floats anywhere in the money path.
- **Timestamps:** all are `timestamptz(3)`. `@prisma/adapter-pg` writes them as UTC text without an offset and reads them assuming UTC, so the app pins every connection to `TimeZone=UTC` (`src/server/pg-session.ts`). The container itself runs in Europe/Sarajevo, so `psql` shows local times. Values written by SQL (`now()`) and by the app agree. `tests/integration/timestamps.test.ts` guards this.

## Indexes for hot paths

| Index | Serves |
| --- | --- |
| `Order (restaurantId, status, createdAt)` | Waiter overview, manager order list, analytics |
| `OrderItem (restaurantId, station, status)` | Kitchen and bar boards |
| `Bill (restaurantId, status, paidAt)` | Revenue and analytics (only paid bills count) |
| `TableSession (restaurantId, status)` | Open tables |
| `ServiceRequest (restaurantId, status, createdAt)` | Open waiter calls and bill requests |

## Seed data

`npm run db:seed` runs `prisma/seed.ts`. It upserts by natural keys (slug, email, table number, product slug), so it is safe to run repeatedly.

- Platform settings and the 8 demo accounts, hashed with argon2id.
- **Café Central:** 20 tables, 8 categories, 41 products, kitchen and bar on.
- **Urban Lounge:** 12 tables, 5 categories, 20 products, waiter only.
- **Bistro Most:** inactive, with an expired subscription.
- Subscriptions, logos, product photos (`public/images/products`, credits in `CREDITS.md`) and a backdated audit trail.
- **Activity** (`prisma/seed/activity.ts`): 30 days of history from a deterministic random generator, with paid bills split between cash and card and consistent totals and status history. The seed also creates the current state: open visits with orders in every status, one rejected order, open waiter calls and bill requests, and a few unavailable products. Activity is generated only when a restaurant has no orders. `npm run db:seed:fresh` deletes that restaurant activity and generates it again.

Flags: `--reset-activity` regenerates activity; `--no-activity` skips it (used by the test harness).

## Common tasks

```bash
npm run db:migrate          # after editing schema.prisma: create and apply a migration
npm run db:deploy           # apply committed migrations (CI, fresh machine)
npm run db:studio           # browse data
npm run db:reset            # drop everything, migrate, seed (destroys all data)
docker compose down         # stop PostgreSQL; the volume keeps the data
docker volume rm smartorder_pgdata   # delete the data volume completely
```
