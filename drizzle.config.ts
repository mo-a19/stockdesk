import { defineConfig } from "drizzle-kit";

// Used only to generate SQL migrations. `npm run db:migrate` applies them.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
