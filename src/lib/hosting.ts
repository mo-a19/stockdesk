/**
 * Where the app is running. Netlify only sets NETLIFY while it builds, so
 * next.config.ts saves the answer in HOSTED_ON for the running app.
 */
export const onNetlify = process.env.HOSTED_ON === "netlify" || process.env.NETLIFY === "true";
export const onVercel = Boolean(process.env.VERCEL);

/**
 * The visitor's address, used to limit login attempts. Each host has its own header
 * that visitors can't fake. On Netlify they could fake the usual ones, so those are ignored there.
 */
export function visitorAddress(headers: Pick<Headers, "get">, netlify = onNetlify): string {
  if (netlify) return headers.get("x-nf-client-connection-ip") ?? "unknown";
  return headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}
