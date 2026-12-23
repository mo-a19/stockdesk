# StockDesk

Tells a small business what to order, when, and what it really costs. Inventory and purchase orders for shops that buy from suppliers and keep stock in more than one place.

This is a personal demo project, not client work. All companies and people in it are made up.

![Dashboard with stock value, low stock and open orders](docs/screenshots/dashboard.png)

## What it does

- **Products:** add, edit, archive, search and filter. Import a CSV file and see which rows have mistakes. Export to CSV.
- **Locations:** stock per location, and transfers between them.
- **Suppliers:** contacts, lead time, what they sell and at what price, and past orders.
- **Purchase orders:** draft, approved, sent, partly received, received or cancelled, with a PDF to send.
- **Receiving:** receive everything or a part. Shipping and duty are shared across the items by value.
- **Reorder forecast:** the day a product runs out, the last good day to order, and how many.
- **Low stock:** a warning at the reorder level, or earlier when a new delivery would come too late. One button writes draft orders grouped by supplier.
- **Stock history:** who changed what, when and why, with the quantity before and after.
- **Reports:** stock value, spending by supplier, and fast and slow movers, all with CSV export.
- **Team:** invite links and three roles. Each sign-up gets its own separate company.

| Role | Can do |
| --- | --- |
| Admin | Everything, including team and settings |
| Manager | Products, locations, transfers, suppliers, orders, receiving and reports |
| Staff | See stock, receive deliveries and adjust stock |

## Try the demo

Press **Try the demo** on the first page, or choose a role on the login page. You can also log in by hand:

| Email | Role |
| --- | --- |
| `admin@demo.stockdesk.example` | Admin |
| `manager@demo.stockdesk.example` | Manager |
| `staff@demo.stockdesk.example` | Staff |

The password for all three is `stockdesk-demo`. It is public on purpose. Demo users can't change the login, invite people or delete the company, and the demo goes back to its starting state once a day.

## Screenshots

| | |
| --- | --- |
| ![Landing page](docs/screenshots/landing.png) | ![A purchase order that is partly received](docs/screenshots/order.png) |
| ![Receiving a delivery with shipping and duty](docs/screenshots/receive.png) | ![Spending report](docs/screenshots/spending.png) |

On a phone, in dark mode:

<img src="docs/screenshots/phone-dashboard.png" width="240" alt="Dashboard on a phone"> <img src="docs/screenshots/phone-product.png" width="240" alt="A product on a phone"> <img src="docs/screenshots/phone-stock-value.png" width="240" alt="Stock value report on a phone">

## Built with

Next.js (App Router), React, TypeScript in strict mode, Tailwind CSS and shadcn/ui. PostgreSQL with Drizzle ORM. Better Auth for email and password login, Zod for checking input, @react-pdf/renderer for PDFs and Recharts for charts. Vitest and Playwright for tests.

## Run it on your computer

You need [Node.js](https://nodejs.org) 24 or newer (tested with 26). You don't need to install a database.

```
npm install
npm run setup      # creates .env.local with random secrets
npm run db:seed    # creates the tables and the demo company
npm run dev
```

Open http://localhost:3000.

Good to know:

- Without a database address, the app uses PGlite: a small Postgres that saves its files in `.data/`.
- PGlite can only be opened by one program. Stop the app before you run `db:seed`, `db:migrate` or `build`.
- To use your own Postgres server, put its address in `.env.local` as `DATABASE_URL`, then run `npm run db:seed` again.
- `npm run db:seed` resets the demo company only. Other companies are not touched.

## Tests

```
npm run typecheck
npm run lint
npm test                             # calculations and database rules
npx playwright install chromium      # only the first time
npm run build
npm run test:e2e                     # the whole app in a real browser
```

- `npm test` also starts a temporary Postgres server and changes the same stock from ten connections at once, with the normal Postgres driver and with Neon's driver.
- The browser tests use their own database. One test follows an order all the way: log in, create, approve, send, receive a part, receive the rest, then check stock, cost and history. Others check every page for accessibility problems and sideways scrolling, on desktop and phone.

## Database design

```mermaid
erDiagram
  workspaces ||--o{ members : has
  users ||--o| members : "belongs through"
  workspaces ||--o{ invites : has
  workspaces ||--o{ products : owns
  workspaces ||--o{ locations : owns
  workspaces ||--o{ suppliers : owns
  products ||--o{ stock_levels : "is kept as"
  locations ||--o{ stock_levels : holds
  products ||--o{ stock_movements : "has history"
  locations ||--o{ stock_movements : "has history"
  transfers ||--|{ transfer_items : has
  products ||--o{ transfer_items : "is moved in"
  suppliers ||--o{ supplier_contacts : has
  suppliers ||--o{ supplier_products : sells
  products ||--o{ supplier_products : "is sold as"
  suppliers ||--o{ purchase_orders : receives
  purchase_orders ||--|{ purchase_order_items : has
  purchase_orders ||--o{ purchase_order_events : "has history"
  purchase_orders ||--o{ receipts : "is delivered in"
  receipts ||--|{ receipt_items : has
  receipts ||--o{ stock_movements : adds
  transfers ||--o{ stock_movements : adds
```

How it keeps the numbers right:

- **One transaction.** Stock and its history record are saved together, or not at all. The product row is locked first, so changes made at the same moment wait for each other.
- **Never below zero.** The code checks it, and a database rule refuses it too.
- **No double saving.** Every form has its own ID. Sending the same delivery twice adds the stock once.
- **Whole cents.** Money is stored as whole numbers of the smallest unit, never as decimals that can drift.
- **Exact cost sharing.** Shipping and duty are shared by value. Leftover cents go to the items with the largest remainders, so the parts always add up to the total.
- **Honest forecasts.** The speed comes from stock sold or used in the last 8 weeks, without the days it was out of stock. Damaged, lost and moved stock doesn't count. With less than two weeks in stock, or sales on only one day, there is no forecast.
- **Average cost** is stock value divided by quantity, including shipping and duty.
- **Fixed history.** A database trigger refuses edits to stock history and deliveries.
- **Separate companies.** Every query is limited to one company, and links between tables include the company, so the database refuses to mix them.
- **Roles are checked on the server** for every action, not only hidden in the menu.

## Put it online

You need two long random texts. Run this once for each:

```
node -e "console.log(crypto.randomBytes(32).toString('hex'))"
```

They go into these environment variables, on either host:

- `BETTER_AUTH_SECRET`: signs the login sessions
- `CRON_SECRET`: protects the daily demo reset

You never have to copy a database password. Each deployment creates the tables, and the demo company if it is missing.

### Netlify

1. Push this project to your own GitHub repository and import it in Netlify. `netlify.toml` has the build settings.
2. Add the two environment variables for all deploy contexts.
3. Deploy, open the address and press **Try the demo**.

Netlify makes the database by itself during the first deployment. It does this because `@netlify/database` is in `package.json`, so keep that package even though the code never imports it.

Deploy previews get their own copy of the database, so testing there never changes the live data. The daily reset (`netlify/functions/reset-demo.mjs`, 04:00 UTC) only runs for the live site.

### Vercel

1. Push this project to your own GitHub repository and import it in [Vercel](https://vercel.com/new).
2. Add the two environment variables for **Production** and press Deploy. **This first try fails**, because there is no database yet.
3. Open **Storage**, choose **Neon**, create a free database and connect it to **Production** only. This adds `DATABASE_URL` for you.
4. Redeploy, open the address and press **Try the demo**.

`vercel.json` runs the daily reset between 04:00 and 05:00 UTC on the free plan. Preview deployments fail on purpose, because they have no database.

Using your own domain? Also set `BETTER_AUTH_URL` to its full address, such as `https://stock.example.com`, and deploy again.

## Known limits

- The app sends no email. You copy invite links yourself, and there is no "forgot password".
- A login belongs to one company.
- Quantities are whole units.
- The forecast expects sales to go on as in the last 8 weeks. It doesn't know about seasons.
- The currency can't change once a company has products.
- Vercel calls Cron Jobs a legacy feature that it will move to its newer Schedules. It works today on all plans.
