import { eq } from "drizzle-orm";
import { connect } from "../src/db";
import { workspaces } from "../src/db/schema";
import { DEMO_WORKSPACE_ID, restoreDemo } from "../src/server/demo/seed";

// Updates the database tables, then puts the demo company back to the start.
// With --if-missing it leaves an existing demo alone. Vercel uses that for each deployment.
const { db, close } = await connect(process.env.DATABASE_URL || undefined, { migrate: true });
const [demo] = await db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.id, DEMO_WORKSPACE_ID));
if (demo && process.argv.includes("--if-missing")) {
  console.log("The database is up to date. The demo company was already there.");
} else {
  await restoreDemo(db);
  console.log("The demo company is ready.");
}
await close();
process.exit(0);
