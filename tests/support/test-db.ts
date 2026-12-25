/**
 * Prepares a dedicated test database: applies migrations, empties every table and seeds the
 * demo catalog (no generated activity). Refuses to touch anything but *_test / *_e2e databases,
 * so the development database can never be wiped by a test run.
 */
import { execFileSync } from "node:child_process";
import { Client } from "pg";

// Test runners are started from the project root (npm scripts).
const ROOT = process.cwd();
// On Windows `npx` is a .cmd shim, which can only be started through a shell.
const SHELL = process.platform === "win32";

export function assertTestDatabase(url: string | undefined): string {
  if (!url) throw new Error("Test database URL is not set (TEST_DATABASE_URL / E2E_DATABASE_URL in .env).");
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!/_(test|e2e)$/.test(name)) {
    throw new Error(`Refusing to reset database "${name}": only databases ending in _test or _e2e may be reset.`);
  }
  return url;
}

export async function prepareTestDatabase(rawUrl: string | undefined, { seed = true } = {}) {
  const url = assertTestDatabase(rawUrl);
  const env = { ...process.env, DATABASE_URL: url };
  execFileSync("npx", ["prisma", "migrate", "deploy"], { cwd: ROOT, env, stdio: "pipe", shell: SHELL });

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const { rows } = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
    );
    if (rows.length > 0) {
      await client.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
    }
  } finally {
    await client.end();
  }
  if (seed)
    execFileSync("npx", ["tsx", "prisma/seed.ts", "--no-activity"], { cwd: ROOT, env, stdio: "pipe", shell: SHELL });
}
