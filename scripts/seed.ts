import { connect } from "../src/db";
import { restoreDemo } from "../src/server/demo/seed";

const connection = await connect(process.env.DATABASE_URL || undefined, { migrate: true });
await restoreDemo(connection.db);
console.log("The demo company is ready.");
await connection.close();
process.exit(0);
