import { connect } from "../src/db";

const connection = await connect(process.env.DATABASE_URL || undefined, { migrate: true });
console.log(`Database is up to date (${connection.driver}).`);
await connection.close();
process.exit(0);
