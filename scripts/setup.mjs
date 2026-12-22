// Creates .env.local with fresh random secrets. Never overwrites an existing file.
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

if (existsSync(".env.local")) {
  console.log(".env.local already exists, nothing changed.");
} else {
  const secret = () => randomBytes(32).toString("base64url");
  writeFileSync(
    ".env.local",
    [
      "# Local secrets. This file is ignored by Git.",
      "DATABASE_URL=",
      `BETTER_AUTH_SECRET=${secret()}`,
      "BETTER_AUTH_URL=http://localhost:3000",
      `CRON_SECRET=${secret()}`,
      "",
    ].join("\n"),
  );
  console.log("Created .env.local with new random secrets.");
}
