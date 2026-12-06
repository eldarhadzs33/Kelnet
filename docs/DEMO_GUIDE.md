# Demo guide

A ten-minute walkthrough that shows the whole flow on real devices: a guest's phone, a waiter's tablet, and kitchen and bar screens on a laptop. All screens are in Bosnian. The labels below match what you will click.

## Before the demo (5 minutes)

1. Start the database and the app:
   ```bash
   docker compose up -d
   npm run lan:ip            # copy the two lines it prints into .env
   npm run db:seed:fresh     # fresh demo orders, so live tickets show realistic waiting times
   npm run dev               # or: npm run build && DEMO_MODE=true npm run start
   ```
2. On the laptop, open `http://<LAN-IP>:3000`. In the dark panel "Adresa za druge uređaje", check that the address is the LAN IP and not `localhost`.
3. Put every device on the same Wi-Fi. If a phone cannot load the page, open port 3000 in the laptop's firewall (`sudo firewall-cmd --add-port=3000/tcp` on Fedora).
4. Sign in on each staff device from the landing page, using "Prijavi se" next to each role. Every account's password is `SmartOrder123!`. One browser holds one login, so on a single computer use a private window per role.

| Device | Account | Screen |
| --- | --- | --- |
| Tablet | `waiter@central.test` | Konobar |
| Laptop window 1 | `kitchen@central.test` | Kuhinja |
| Laptop window 2 | `bar@central.test` | Šank |
| Phone | none | Guest: scan a table QR code |

## The story

```mermaid
sequenceDiagram
  participant P as Phone (guest)
  participant T as Tablet (waiter)
  participant K as Kitchen
  participant B as Bar

  P->>P: scan table QR, browse, add burger + 2 espressos
  P->>T: Pošalji narudžbu
  T->>T: Sto N: Prihvati
  T->>K: burger
  T->>B: espressos
  B->>B: Počni pripremu, Sve spremno
  K->>K: Počni pripremu, Sve spremno
  K-->>T: Spremno za dostavu
  T->>P: Dostavljeno
  P->>T: Zatraži račun (Kartica)
  T->>T: Potvrdi plaćanje, Naplaćeno
  T-->>P: Hvala na posjeti!
```

### 1. The guest orders (phone)

- Scan a QR code from "Gost: skenirajte sto telefonom" on the landing page. Each code is a real free table at Café Central. The menu opens with the table number at the top, and no app or sign-in is needed.
- Show the category chips, the search, the photos, and the "Popularno" and "Nedostupno" badges.
- Add a **Cheeseburger** and two **Espresso**, then open **Pregledaj korpu**. Optionally add a note to a line, such as "Bez luka".
- Tap **Pošalji narudžbu**. The tracking page shows **Narudžba poslana**.

### 2. The waiter approves (tablet)

- Within about two seconds, the table card shows **Nova narudžba**, the request appears in "Zahtjevi" and a toast pops up. The request stays listed until someone handles it.
- Open the table and tap **Prihvati**. The phone switches to **Narudžba prihvaćena**.
- Point out that the waiter could also **Odbij** an order with a reason, and the guest would see why.

### 3. Kitchen and bar prepare (laptop)

- The kitchen board shows only the burger, and the bar board shows only the espressos. Each ticket shows how the other station is progressing, for example "Šank: 0/1 spremno".
- On the bar, tap **Počni pripremu**, then **Sve spremno**. The phone shows **U pripremi**, because the kitchen is not done yet.
- On the kitchen, tap **Počni pripremu**, then **Sve spremno**. The phone shows **Spremna**, and the waiter's table turns to **Spremno za dostavu**.
- Optional: open **Dostupnost** on the kitchen screen and mark a dish unavailable. It disappears from ordering on the phone within seconds.

### 4. Delivery, bill and payment

- On the tablet, tap **Dostavljeno**.
- On the phone, tap **Zatraži račun**, choose **Kartica** and confirm. The waiter sees "Gost traži račun, kartica", with the card already preselected in the payment dialog.
- On the tablet, tap **Potvrdi plaćanje**, then **Naplaćeno**. The phone shows **Hvala na posjeti!** and the table is free again.
- Scanning the same QR code now starts a new visit, so the next guest cannot see or add to the previous bill.

### 5. Waiter call (any time)

On the phone, tap **Pozovi konobara** and pick a reason. The tablet shows the call with the reason and how long the guest has been waiting. **Riješeno** clears it.

## The manager's view (laptop, `manager@central.test`)

- **Pregled:** today's revenue (paid bills only), open tables, orders waiting for approval, and a 30-day revenue chart.
- **Analitika:** daily and weekly trends, payment-method split, top products, and busy hours. Every chart has a table view.
- **Narudžbe:** a filterable history, with date pickers in DD.MM.YYYY format.
- **Meni:** edit a price and point out that past orders keep the old price (history is preserved). Upload a photo, mark a product unavailable, reorder categories.
- **Stolovi i QR:** download a table's QR code, print all table cards, and rotate a code ("Novi QR kod") to invalidate a photographed one.
- **Osoblje:** add a waiter, reset a password, deactivate an account. A deactivated account is locked out on its next request.

## A café without a kitchen screen (Urban Lounge)

Sign in as `waiter@urban.test` and scan an Urban Lounge table from the landing page (switch tabs at the top of the demo section).

- Orders go straight to the waiter, who taps **Prihvati**, then **Moje stavke spremne**, then **Dostavljeno**.
- `manager@urban.test` opening `/kitchen` sees "Kuhinjski modul nije aktivan" instead of a board.

## Platform admin (`admin@smartorder.test`)

- **Pregled:** monthly subscription revenue, restaurant count, and subscriptions that need attention (expiring soon, past due).
- **Objekti → Novi objekat:** register a restaurant with its own slug and first manager, then sign in as that manager in a private window.
- On Urban Lounge's **Moduli** tab, switch on **Kuhinjski ekran**. New food orders from Urban Lounge now go to a kitchen board. Switch it off again afterwards to restore the demo.
- Planned modules (reservations, promotions, and others) are listed under "U planu" and cannot be switched on.
- **Aktivnost** shows the audit trail of these changes.

## Resetting after a demo

```bash
npm run db:seed:fresh   # regenerate orders and visits; menus, accounts and settings stay
```

Any changes made during the demo, such as prices, staff, modules or new restaurants, remain until you change them back. `npm run db:reset` restores everything but deletes all data.
