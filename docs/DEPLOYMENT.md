# Deployment

This guide puts SmartOrder on one server with HTTPS, a database, and daily backups. Every restaurant uses the same installation; you register each one from the admin screen.

```mermaid
flowchart LR
  Phone["Guest phones<br/>staff tablets"] -- "HTTPS 443" --> Caddy
  subgraph Server["One server (Docker Compose)"]
    Caddy["caddy<br/>automatic HTTPS"] --> App["app<br/>Next.js, runs migrations on start"]
    App --> DB[("db<br/>PostgreSQL 17")]
    Backup["backup<br/>daily pg_dump + uploads"] --> DB
  end
  Backup --> Files["./backups"]
```

## What you need

- A Linux server with Docker and the Compose plugin: a VPS with 2 GB RAM and 20 GB disk is enough to start.
- A domain or subdomain whose DNS **A record points to the server's IP**, for example `app.example.com`.
- Ports 80 and 443 open to the internet. Caddy needs port 80 to obtain the certificate.

## First installation

```bash
git clone https://github.com/eldarhadzs33/Kelnet.git smartorder
cd smartorder
cp .env.production.example .env.production
```

Edit `.env.production`:

```bash
DOMAIN=app.example.com
APP_BASE_URL=https://app.example.com
AUTH_SECRET=<output of: openssl rand -hex 32>
POSTGRES_PASSWORD=<output of: openssl rand -hex 32>
```

Start everything. The first build takes a few minutes:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

The app applies database migrations every time it starts. Check that all four services are up and the app is healthy:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml ps
curl https://app.example.com/api/health      # {"status":"ok"}
```

Create your own super admin. **Do not run the demo seed in production**: it creates accounts with a public password.

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec app \
  npm run admin:create -- --email you@example.com --name "Ime Prezime"
```

It prints a generated password once. Sign in at `https://app.example.com/login`.

## Onboarding a restaurant

1. In **Admin → Objekti → Novi objekat**, enter the name, the menu address (slug), the kitchen and bar screens, the subscription and the first manager. Give the manager their temporary password.
2. The manager signs in. They then:
   - change their password in **Osoblje**;
   - fill in the menu in **Meni**;
   - create the tables in **Stolovi i QR**;
   - add staff accounts.
3. Print the table cards (**Štampaj sve kartice**) and put them on the tables. The QR codes point to `APP_BASE_URL`, so set the final domain before printing.
4. Run one service with paper as a fallback, then go live.

Restaurant devices only need a browser: a tablet for the waiter, and screens or tablets for the kitchen and bar if those modules are on.

## Updating

```bash
git pull
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

Migrations run automatically on start. Take a manual backup first (below) when an update changes the database.

## Backups

The `backup` service writes `backups/db-<date>.sql.gz` and `backups/uploads-<date>.tar.gz` once a day and keeps 14 days (`KEEP_DAYS`).

These files sit on the same server. **Copy them off the server regularly**, for example with `rsync` to another machine or cloud storage, otherwise losing the server means losing the backups too.

Take a backup now:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec db \
  pg_dump -U smartorder smartorder | gzip > backups/manual-$(date +%F).sql.gz
```

Restore into an empty database. This replaces all data:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml stop app
gunzip -c backups/db-YYYYMMDD-HHMMSS.sql.gz | docker compose --env-file .env.production \
  -f docker-compose.prod.yml exec -T db psql -U smartorder -d smartorder
docker compose --env-file .env.production -f docker-compose.prod.yml start app
```

## Useful commands

```bash
C="docker compose --env-file .env.production -f docker-compose.prod.yml"
$C logs -f app                 # application logs
$C restart app                 # restart after changing .env.production
$C exec app npm run admin:create -- --email you@example.com --name "Ime"   # reset admin password
$C down                        # stop (data volumes are kept)
```

## Running inside one restaurant instead

Without a domain, the same stack runs on a small PC in the restaurant. Use `DOMAIN=:80` and `APP_BASE_URL=http://<pc-ip>` with a fixed IP set in the router. Caddy then serves plain HTTP on the local network. Guests must be connected to the restaurant's Wi-Fi to order, and traffic is unencrypted, so a hosted server with a domain is the better choice.

## Before going live: checklist

- [ ] `DOMAIN` and `APP_BASE_URL` are the final address; HTTPS works
- [ ] `AUTH_SECRET` and `POSTGRES_PASSWORD` are long random values, and `.env.production` is not in git
- [ ] The demo seed was **not** run; the super admin was created with `admin:create`
- [ ] Backups appear in `backups/` and are copied off the server
- [ ] Each manager has changed their temporary password
- [ ] A test order went from a guest phone to the waiter, kitchen and bar, and was paid
