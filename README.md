# SmartOrder

QR ordering and table service for cafés and restaurants, built as a locally hosted, multi-tenant prototype. A guest scans the QR code on their table, orders from their phone and asks for the bill. The waiter approves orders and takes payment. Kitchen and bar screens see only what they have to prepare. Managers run the menu, tables, staff and analytics for their restaurant, and a platform admin manages restaurants, modules and subscriptions.

The interface is in Bosnian, prices are in KM, and times use the 24-hour clock in Europe/Sarajevo.

```mermaid
flowchart LR
  G["Gost (telefon)"] -- "QR kod, narudžba" --> W["Konobar"]
  W -- "prihvata" --> K["Kuhinja"]
  W -- "prihvata" --> B["Šank"]
  K -- "spremno" --> W
  B -- "spremno" --> W
  W -- "dostavlja, naplaćuje" --> G
  M["Menadžer"] -. "meni, stolovi, osoblje, analitika" .- W
  A["Super admin"] -. "objekti, moduli, pretplate" .- M
```

## Technology

| Layer | Choice |
| --- | --- |
| App | Next.js 16.5 (App Router, route handlers, `proxy.ts`), React 19, TypeScript strict |
| Data | PostgreSQL 17 in Docker, Prisma 7.10 with `@prisma/adapter-pg` |
| Auth | Auth.js v5 (credentials, JWT), argon2id password hashing |
| UI | Tailwind CSS 4, shadcn/ui, Lucide icons, Geist font, Recharts, Sonner toasts |
| State | TanStack Query (server state and polling), Zustand (cart), React Hook Form with zod |
| Utilities | zod 4, date-fns 4 with `@date-fns/tz`, `qrcode` |
| Tests | Vitest 5 (unit and integration), Playwright (end-to-end) |
| Tooling | ESLint, Prettier with the Tailwind plugin |

Everything runs locally and needs no paid service. Product photos are bundled in `public/images/products` (free licences, see `CREDITS.md` there).

## Requirements

- Node.js 22 or newer, npm 10
- Docker with Docker Compose (runs PostgreSQL 17)
- Free ports 3000 (app) and 5434 (database). Change `POSTGRES_PORT` in `.env` if 5434 is taken.

## Quick start

```bash
cp .env.example .env              # then set AUTH_SECRET: openssl rand -base64 32
npm install
docker compose up -d              # PostgreSQL, plus the smartorder_test and smartorder_e2e databases
npm run db:deploy                 # apply migrations
npm run db:seed                   # demo restaurants, menus, tables, accounts and 30 days of history
npm run dev                       # http://localhost:3000
```

The landing page at `/` lists demo restaurants, free tables with their real QR codes, and one-click logins for every role. It appears in development, or when `DEMO_MODE=true`.

The seed is idempotent, so running it again does not create duplicates. To regenerate orders so that the live tickets look fresh before a demo, run `npm run db:seed:fresh`.

## Environment variables

All variables live in `.env` (copied from `.env.example`). Only variables prefixed `NEXT_PUBLIC_` reach the browser.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Docker database credentials and host port (default 5434) |
| `DATABASE_URL` | App and seed connection string |
| `TEST_DATABASE_URL`, `E2E_DATABASE_URL` | Databases for integration and end-to-end tests; names must end in `_test` / `_e2e` |
| `AUTH_SECRET` | Signs staff session tokens. Generate with `openssl rand -base64 32`. |
| `AUTH_TRUST_HOST` | `true`, so sign-in works when the app is opened through a LAN IP address |
| `APP_BASE_URL` | Address encoded into table QR codes. Use the LAN address for phone testing. |
| `ALLOWED_DEV_ORIGINS` | Comma-separated hosts allowed to load dev assets (your LAN IP) |
| `DEMO_MODE` | `true` shows demo accounts and table QR codes on `/` and `/login` under `npm run start`. Always on in development. |
| `NEXT_PUBLIC_POLL_INTERVAL_MS` | Refresh interval of live screens (default 1500). Built into the client, so rebuild after changing it. |
| `UPLOAD_DIR` | Folder for uploaded logos and product photos (default `storage/uploads`) |

## Testing on phones and tablets (same Wi-Fi)

The dev and production servers bind to `0.0.0.0`, so other devices on your network can reach them.

1. Run `npm run lan:ip`. It prints this computer's address and the two `.env` lines to use, for example:
   ```
   APP_BASE_URL="http://192.168.0.19:3000"
   ALLOWED_DEV_ORIGINS="192.168.0.19"
   ```
2. Put them in `.env` and restart the server. `APP_BASE_URL` is what table QR codes point to.
3. On the phone, open the address, or scan the QR code shown under "Adresa za druge uređaje" on the landing page.
4. If the page does not load, allow incoming TCP port 3000 in the firewall. On Fedora: `sudo firewall-cmd --add-port=3000/tcp`. Add `--permanent` to keep it after a reboot.

The customer cookie is only marked `Secure` over HTTPS, so ordering works over plain HTTP on the LAN. One browser holds one staff login. To use several roles on one computer, use separate browser profiles or private windows.

For a faster, production-like run: `npm run build && npm run start`. Demo shortcuts then appear only if `DEMO_MODE=true`.

### Testing QR codes

- **Real codes on screen:** the landing page shows real codes for up to four free tables per restaurant. Scan one with the phone camera: the menu opens already linked to that table.
- **Printed cards:** in **Manager → Stolovi i QR**, each table has its QR code, a PNG download and a printable card. "Štampaj sve kartice" prints every table. Print a few and put them on real tables.
- **Without a camera:** "Otvori ovdje" on the landing page, or "Otvori kao gost" in a table's menu, opens the same link in the browser.
- **After changing `APP_BASE_URL`:** restart the server. Codes are generated on request, so they pick up the new address immediately. Cards printed earlier still point to the old address.
- **Retiring a code:** "Novi QR kod" in a table's menu retires a photographed or misused code. The old code then shows "QR kod nije važeći".

## Demo accounts

Every account uses the password `SmartOrder123!`. These accounts exist for development only.

| Role        | Restaurant   | Email                   | Opens                    |
| ----------- | ------------ | ----------------------- | ------------------------ |
| Super admin | Platform     | `admin@smartorder.test` | `/admin`                 |
| Manager     | Café Central | `manager@central.test`  | `/manager`               |
| Waiter      | Café Central | `waiter@central.test`   | `/waiter`                |
| Kitchen     | Café Central | `kitchen@central.test`  | `/kitchen`               |
| Bar         | Café Central | `bar@central.test`      | `/bar`                   |
| Manager     | Urban Lounge | `manager@urban.test`    | `/manager`               |
| Waiter      | Urban Lounge | `waiter@urban.test`     | `/waiter`                |
| Manager     | Bistro Most  | `manager@most.test`     | cannot log in (inactive) |

- **Café Central (Sarajevo):** 20 tables, 8 categories and 41 products. Kitchen and bar screens are on.
- **Urban Lounge (Travnik):** 12 tables, 5 categories and 20 products. It runs without kitchen or bar screens, so the waiter handles everything.
- **Bistro Most:** inactive, with an expired subscription. It shows how deactivation locks a tenant out.

## Main URLs

| URL                           | Who             | What                                                                      |
| ----------------------------- | --------------- | ------------------------------------------------------------------------- |
| `/`                           | everyone        | Product page and, in demo mode, the device launchpad                      |
| `/r/<slug>/table/<qrToken>`   | guest           | Target of a table QR code: opens the visit and redirects to the menu      |
| `/r/<slug>/menu`              | guest           | Menu. Browsing is public, ordering needs a scanned table.                 |
| `/r/<slug>/cart`, `/order`    | guest           | Cart; order tracking, waiter call and bill request                        |
| `/login`                      | staff           | Sign-in                                                                   |
| `/waiter`                     | waiter, manager | Tables, requests, order approval, delivery, payment                       |
| `/kitchen`, `/bar`            | kitchen/bar, manager | Preparation boards                                                   |
| `/manager/...`                | manager         | Overview, analytics, orders, menu, tables and QR codes, staff, settings   |
| `/admin/...`                  | super admin     | Restaurants, modules, subscriptions, platform settings                    |

## Scripts

| Command                                       | Does                                                                 |
| --------------------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                                 | Dev server on `0.0.0.0:3000` (`dev:local` binds to localhost only)    |
| `npm run build`, `npm run start`              | Production build and server on `0.0.0.0:3000`                        |
| `npm run lan:ip`                              | Prints the LAN address and the matching `.env` lines                 |
| `npm run db:up`, `npm run db:down`            | Start or stop PostgreSQL (the data volume is kept)                    |
| `npm run db:migrate`                          | Create and apply a migration after a schema change                   |
| `npm run db:deploy`                           | Apply existing migrations                                            |
| `npm run db:seed`                             | Idempotent demo seed                                                 |
| `npm run db:seed:fresh`                       | Seed and regenerate demo orders (deletes orders, keeps everything else) |
| `npm run db:reset`                            | Drop and recreate the dev database, migrate and seed. Destroys all data. |
| `npm run db:studio`                           | Prisma Studio                                                        |
| `npm run typecheck`, `lint`, `format:check`   | Static checks                                                        |
| `npm run test:unit`                           | Unit tests (pure domain logic, no database)                          |
| `npm run test:integration`                    | Services against the `smartorder_test` database                      |
| `npm run test:e2e`                            | Playwright: builds the app and runs it on port 3100 against `smartorder_e2e` |

Before each run, the integration and end-to-end harnesses migrate, empty and seed their own databases. As a safeguard, they refuse any database whose name does not end in `_test` or `_e2e`, so they cannot touch your dev data.

## Project layout

```
prisma/            schema.prisma, migrations/, seed.ts and seed/ (menus, demo activity, audit trail)
scripts/           lan-ip.ts, fetch-product-images.ts
src/app/           pages (guest /r, staff /waiter /kitchen /bar, /manager, /admin) and api/ route handlers
src/components/    UI by area: customer, waiter, preparation, manager, admin, landing, shared, ui (shadcn)
src/features/      per-domain pure logic (domain.ts) and zod schemas
src/server/        db client, authorization, route-handler wrapper, services (all business logic), audit, rate limit
src/lib/           money, time, labels, live polling hook, API client
tests/             unit/, integration/, e2e/ and support/ (test database guard)
docs/              architecture, database, security, demo guide, future modules
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): layers, request flow, order lifecycle, live updates
- [docs/DATABASE.md](docs/DATABASE.md): ER diagram, tenant-safe keys, invariants, timestamps
- [docs/SECURITY.md](docs/SECURITY.md): authentication, tenant isolation, guest sessions, abuse limits
- [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md): a ten-minute demo across several devices
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): running it for real restaurants (Docker, HTTPS, backups)
- [docs/FUTURE_MODULES.md](docs/FUTURE_MODULES.md): planned modules and the path to production
- [CHECKLIST.md](CHECKLIST.md): spec requirements and their status

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `docker compose up` fails: port already allocated | Another Postgres uses 5434. Set `POSTGRES_PORT` and the port in the three database URLs in `.env`. |
| `Can't reach database server` | `docker compose ps` should show `smartorder-postgres` as healthy. Start it with `docker compose up -d`. |
| The landing page says the database is unavailable | Run `npm run db:deploy` and `npm run db:seed`, then reload. |
| The phone cannot open the page | Check that the phone and the computer are on the same Wi-Fi network (guest networks often isolate devices). Open port 3000 in the firewall. Use the address from `npm run lan:ip`. |
| The page opens on the phone but stays blank or unstyled in dev | Add the computer's IP to `ALLOWED_DEV_ORIGINS` and restart `npm run dev`. |
| Scanning a code opens `localhost` | `APP_BASE_URL` still points to localhost. Set it to the LAN address and restart. |
| Staff login keeps returning to the sign-in page | Make sure `AUTH_SECRET` is set and `AUTH_TRUST_HOST=true`. After 8 wrong passwords, wait 5 minutes. |
| "Vaša sesija je istekla" on the guest phone | The guest session lasted longer than its time limit, or the bill was paid. Scan the table code again. |
| Live tickets show very long waiting times | Demo orders were generated a while ago. Run `npm run db:seed:fresh`. |
| `next build` fails with a stale-type error after pulling | Run `npm install` (runs `prisma generate`) and `npm run typecheck`. |
| End-to-end tests cannot start the server on port 3100 | Stop whatever uses port 3100. To reuse an existing build, run with `E2E_SKIP_BUILD=1`. |

## Known limitations

This is a prototype for a local network, not a production deployment.

- Live updates poll every 1.5 s (`NEXT_PUBLIC_POLL_INTERVAL_MS`). The layer is isolated in `src/lib/live/` so it can be swapped for SSE.
- Rate limits are kept in memory per server process and reset on restart.
- Uploads are stored on local disk in `storage/uploads`.
- There is no HTTPS on the LAN. Use a reverse proxy with TLS before exposing the app beyond a trusted network.
- Auth.js v5 is still a beta release (`next-auth@5.0.0-beta.32`).
- No real payment terminal or fiscal printer is connected. The waiter confirms payment by hand.
