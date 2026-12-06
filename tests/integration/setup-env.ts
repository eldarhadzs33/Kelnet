import "dotenv/config";
import { assertTestDatabase } from "../support/test-db";

// Point every server module at the test database before anything imports `@/server/db`.
process.env.DATABASE_URL = assertTestDatabase(process.env.TEST_DATABASE_URL);
process.env.DISABLE_RATE_LIMIT = "true";
