import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "pg";
import { connect } from "@/db";

/**
 * Starts a real Postgres server for tests that need several connections at
 * once. PGlite has only one connection, so it can't prove that locks work.
 *
 * The programs come from the free `embedded-postgres` package. They are opened
 * through a link in the temp folder, because Windows can't open files whose
 * full path is longer than 260 characters.
 */
export async function startPostgres() {
  const folder = mkdtempSync(path.join(tmpdir(), "sd-pg-"));
  const link = path.join(folder, "pg");
  const data = path.join(folder, "data");
  const passwordFile = path.join(folder, "password");
  const password = "local-test-only";
  symlinkSync(await programFolder(), link, "junction");
  writeFileSync(passwordFile, password);

  const program = (name: string) =>
    path.join(link, "bin", process.platform === "win32" ? `${name}.exe` : name);
  execFileSync(
    program("initdb"),
    ["-D", data, "-U", "postgres", "-A", "scram-sha-256", `--pwfile=${passwordFile}`, "-E", "UTF8", "--locale=C", "--no-sync"],
    { stdio: "pipe" },
  );

  const port = await freePort();
  const server = spawn(program("postgres"), ["-D", data, "-p", String(port), "-h", "127.0.0.1", "-F"], {
    stdio: "ignore",
  });
  const url = `postgres://postgres:${password}@127.0.0.1:${port}/postgres`;

  async function stop() {
    await stopServer(server, () => execFileSync(program("pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"], { stdio: "pipe" }));
    // Remove the link first, so that deleting the folder can't follow it.
    unlinkSync(link);
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }

  try {
    await waitUntilReady(url, server);
    const connection = await connect(url, { migrate: true });
    return {
      db: connection.db,
      stop: async () => {
        await connection.close();
        await stop();
      },
    };
  } catch (error) {
    await stop();
    throw error;
  }
}

async function programFolder(): Promise<string> {
  const platform = process.platform === "win32" ? "windows" : process.platform;
  const { postgres } = (await import(`@embedded-postgres/${platform}-${process.arch}`)) as { postgres: string };
  return path.resolve(path.dirname(postgres), "..");
}

async function waitUntilReady(url: string, server: ChildProcess) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Postgres stopped with code ${server.exitCode}`);
    const client = new Client({ connectionString: url });
    try {
      await client.connect();
      await client.end();
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw new Error("Postgres did not start in time");
}

async function stopServer(server: ChildProcess, askToStop: () => void) {
  if (server.exitCode !== null) return;
  const stopped = new Promise((resolve) => server.once("exit", resolve));
  askToStop();
  await stopped;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() =>
        address && typeof address === "object" ? resolve(address.port) : reject(new Error("No free port")),
      );
    });
  });
}
