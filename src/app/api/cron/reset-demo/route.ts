import { createHash, timingSafeEqual } from "node:crypto";
import { getDb } from "@/db";
import { restoreDemo } from "@/server/demo/seed";
import { deleteOldRateLimits } from "@/server/rate-limit";
import { deleteOldInvites } from "@/server/services/team";

export const maxDuration = 60;

const hash = (text: string) => createHash("sha256").update(text).digest();

/**
 * Called once a day by netlify/functions/reset-demo.mjs or by Vercel Cron (vercel.json).
 * Both send CRON_SECRET. Nobody else can use it.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const sent = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(hash(sent), hash(`Bearer ${secret}`))) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  const db = await getDb();
  await restoreDemo(db);
  await deleteOldRateLimits(db);
  await deleteOldInvites(db);
  return Response.json({ ok: true });
}
