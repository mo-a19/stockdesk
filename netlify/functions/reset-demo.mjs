/** Netlify runs this once a day. It asks the app to put the demo company back to the start. */
export default async function resetDemo() {
  const response = await fetch(`${process.env.URL}/api/cron/reset-demo`, {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  if (!response.ok) throw new Error(`The demo was not reset (${response.status}).`);
  console.log("The demo company was reset.");
}

export const config = { schedule: "0 4 * * *" };
