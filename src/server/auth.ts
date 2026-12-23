import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { type Database, getDb } from "@/db";
import * as schema from "@/db/schema";

/** On Vercel the address is known, so BETTER_AUTH_URL is only needed for another domain. */
function appUrl(): string {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return domain ? `https://${domain}` : "http://localhost:3000";
}

function createAuth(db: Database) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is missing. Run `npm run setup`, or add it to .env.local or the Vercel project settings.");
  }
  return betterAuth({
    secret,
    baseURL: appUrl(),
    database: drizzleAdapter(db, { provider: "pg", schema, usePlural: true }),
    emailAndPassword: { enabled: true, minPasswordLength: 10, maxPasswordLength: 128 },
    session: { expiresIn: 60 * 60 * 24 * 14 },
    telemetry: { enabled: false },
    // Must stay last: it saves login cookies from server actions.
    plugins: [nextCookies()],
  });
}

let auth: Promise<ReturnType<typeof createAuth>> | undefined;

/**
 * Better Auth is only used from our own server actions. We do not expose its
 * public /api/auth routes, so rate limits and demo rules can't be bypassed.
 */
export function getAuth() {
  auth ??= getDb()
    .then(createAuth)
    .catch((error) => {
      auth = undefined;
      throw error;
    });
  return auth;
}
