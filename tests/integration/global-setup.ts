import "dotenv/config";
import { prepareTestDatabase } from "../support/test-db";

/** Runs once before the integration suite: fresh schema + demo catalog in smartorder_test. */
export default async function setup() {
  await prepareTestDatabase(process.env.TEST_DATABASE_URL);
}
