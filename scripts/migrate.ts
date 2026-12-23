import { connect, databaseUrl } from "../src/db";

const connection = await connect(databaseUrl(), { migrate: true });
console.log(`Database is up to date (${connection.driver}).`);
await connection.close();
process.exit(0);
