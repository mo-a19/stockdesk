import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { onNetlify, onVercel } from "../lib/hosting";
import * as schema from "./schema";

/** One type for every driver, and for transactions too. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export type Connection = { db: Database; close: () => Promise<void>; driver: Driver };
type Driver = "pglite" | "neon" | "postgres";

const migrationsFolder = path.join(process.cwd(), "drizzle");

function pickDriver(url: string | undefined): Driver {
  if (!url) return "pglite";
  if (url === process.env.NETLIFY_DB_URL && process.env.NETLIFY_DB_DRIVER === "serverless") return "neon";
  return new URL(url).hostname.endsWith(".neon.tech") ? "neon" : "postgres";
}

/** Your own DATABASE_URL, or the database that Netlify made for this app. */
export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.NETLIFY_DB_URL || undefined;
}

/**
 * Opens a database connection.
 * - no address: PGlite, saved in .data/pglite
 * - a Neon address: Neon's WebSocket driver, which supports real transactions
 * - anything else: the normal Postgres driver (Docker, tests)
 */
export async function connect(
  url: string | undefined,
  options: { migrate?: boolean } = {},
): Promise<Connection> {
  const driver = pickDriver(url);

  if (driver === "pglite") {
    if (onVercel || onNetlify) {
      throw new Error("There is no database yet. Create one in your hosting settings, then deploy again.");
    }
    // The end-to-end tests use another folder, so they never touch your own data.
    const dir = path.join(process.cwd(), ".data", process.env.LOCAL_DB_NAME || "pglite");
    mkdirSync(path.dirname(dir), { recursive: true });
    const unlock = lockLocalDatabase(`${dir}.lock`);
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const client = await PGlite.create(dir);
    const db = drizzle(client, { schema });
    // The local database always stays up to date by itself.
    await migrate(db, { migrationsFolder });
    return {
      driver,
      db: db as unknown as Database,
      close: async () => {
        await client.close();
        unlock();
      },
    };
  }

  if (driver === "neon") {
    const { Pool, neonConfig } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    if (typeof WebSocket === "undefined") {
      neonConfig.webSocketConstructor = (await import("ws")).default;
    }
    const pool = new Pool({ connectionString: url, max: 10, idleTimeoutMillis: 5000 });
    pool.on("error", reportLostConnection);
    if (onVercel) {
      // Vercel pauses the app between visits. This closes unused connections before it does.
      const { attachDatabasePool } = await import("@vercel/functions");
      attachDatabasePool(pool);
    }
    const db = drizzle(pool, { schema });
    if (options.migrate) {
      const { migrate } = await import("drizzle-orm/neon-serverless/migrator");
      await migrate(db, { migrationsFolder });
    }
    return { driver, db: db as unknown as Database, close: () => pool.end() };
  }

  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const pool = new Pool({ connectionString: url, max: 10 });
  pool.on("error", reportLostConnection);
  const db = drizzle(pool, { schema });
  if (options.migrate) {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(db, { migrationsFolder });
  }
  return { driver, db: db as unknown as Database, close: () => pool.end() };
}

/**
 * Databases close unused connections, for example when Neon goes to sleep. The pool
 * opens a new one by itself, but without this listener the app would stop.
 */
function reportLostConnection(error: Error) {
  console.warn(`An unused database connection was closed: ${error.message}`);
}

/** PGlite files can be opened by one program at a time. A second one could damage them. */
function lockLocalDatabase(file: string): () => void {
  if (existsSync(file)) {
    const pid = Number(readFileSync(file, "utf8"));
    if (pid && pid !== process.pid && isRunning(pid)) {
      throw new Error(
        `The local database is already open in another program (process ${pid}). Stop the running app first, then try again.`,
      );
    }
  }
  writeFileSync(file, String(process.pid));
  const unlock = () => rmSync(file, { force: true });
  process.once("exit", unlock);
  return unlock;
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// Kept on globalThis so hot reloading in development does not open it twice.
type Open = { url: string | undefined; usedAt: number; connection: Promise<Connection> };
const store = globalThis as unknown as { __stockdeskDb?: Open };

const PAUSE = 60_000;

export async function getDb(): Promise<Database> {
  const url = databaseUrl();
  const now = Date.now();
  let open = store.__stockdeskDb;

  // Netlify pauses the app between visits. Its old connections may be dead by then, and
  // the database address can change, so after a quiet minute we start with a new connection.
  if (open && onNetlify && (open.url !== url || now - open.usedAt > PAUSE)) {
    void open.connection.then((old) => old.close()).catch(() => undefined);
    open = undefined;
  }

  if (!open) {
    open = { url, usedAt: now, connection: connect(url) };
    store.__stockdeskDb = open;
  }
  open.usedAt = now;
  try {
    return (await open.connection).db;
  } catch (error) {
    if (store.__stockdeskDb === open) store.__stockdeskDb = undefined;
    throw error;
  }
}
