/**
 * The public demo login. It is meant to be shared, so it is not a secret.
 * The demo workspace is restored every day and has extra limits on the server.
 */
export const DEMO_PASSWORD = "stockdesk-demo";

export const demoUsers = [
  { id: "demo-admin", name: "Mara Lindqvist", email: "admin@demo.stockdesk.example", role: "admin" },
  { id: "demo-manager", name: "Teo Okafor", email: "manager@demo.stockdesk.example", role: "manager" },
  { id: "demo-staff", name: "Priya Halloran", email: "staff@demo.stockdesk.example", role: "staff" },
] as const;
