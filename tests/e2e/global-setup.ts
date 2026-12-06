import "dotenv/config";
import { prepareTestDatabase } from "../support/test-db";

/** Fresh schema + demo catalog (no generated activity) in the E2E database before every run. */
export default async function globalSetup() {
  await prepareTestDatabase(process.env.E2E_DATABASE_URL);
}
