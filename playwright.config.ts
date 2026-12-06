import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run the production build (`next start`) on port 3100 against a separate
 * database (E2E_DATABASE_URL, reset and seeded in global setup), so they never touch dev data.
 * Set E2E_SKIP_BUILD=1 to reuse an existing build.
 */
const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
const start = `npx next start -p ${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // One shared database and live polling: run scenarios one at a time.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  outputDir: "test-results",
  use: {
    baseURL: BASE_URL,
    locale: "bs-BA",
    timezoneId: "Europe/Sarajevo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: process.env.E2E_SKIP_BUILD ? start : `npx next build && ${start}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "",
      APP_BASE_URL: BASE_URL,
      AUTH_URL: BASE_URL,
      AUTH_TRUST_HOST: "true",
      AUTH_SECRET: process.env.AUTH_SECRET ?? "e2e-secret-e2e-secret-e2e-secret-123",
      DISABLE_RATE_LIMIT: "true",
      DEMO_MODE: "true",
      NEXT_PUBLIC_POLL_INTERVAL_MS: "1000",
      UPLOAD_DIR: "storage/e2e-uploads",
    },
  },
});
