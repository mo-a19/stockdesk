import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

// Runs against the production build with its own database. Run `npm run build` first.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run db:seed && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 90_000,
    env: { LOCAL_DB_NAME: "e2e", DATABASE_URL: "", BETTER_AUTH_URL: `http://localhost:${PORT}` },
  },
});
