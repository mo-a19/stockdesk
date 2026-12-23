import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

// Runs against the production build with its own database. Run `npm run build` first.
// Set E2E_DATABASE_URL to an empty test database to use a Postgres server instead of PGlite.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  fullyParallel: true,
  // More browsers at once overload a small laptop: the server and its database share the same processor.
  workers: 2,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Starts with a new database, so sign-up limits from earlier runs don't get in the way.
    command: `node -e "fs.rmSync('.data/e2e',{recursive:true,force:true})" && npm run db:seed && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 90_000,
    env: { LOCAL_DB_NAME: "e2e", DATABASE_URL: process.env.E2E_DATABASE_URL ?? "", CRON_SECRET: "e2e-secret", BETTER_AUTH_URL: `http://localhost:${PORT}` },
  },
});
