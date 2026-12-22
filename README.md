# StockDesk

Inventory and purchase orders for a small business with more than one stock location.
A personal demo project, still being built.

## Run it locally

```
npm install
npm run setup     # creates .env.local with random secrets
npm run db:seed   # creates the demo company
npm run dev
```

Stop the app before running `db:seed` or `db:migrate`: the built-in local database can only be open once.

## Checks

```
npm run typecheck
npm run lint
npm test                              # unit and database tests
npx playwright install chromium       # once
npm run build && npm run test:e2e     # browser tests
```
