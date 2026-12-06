import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { PG_SESSION_OPTIONS } from "./pg-session";

/**
 * Single Prisma client per server process (reused across hot reloads in development).
 * Only server code may import this module – `server-only` makes accidental client imports fail.
 */
function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const adapter = new PrismaPg({ connectionString, max: 10, options: PG_SESSION_OPTIONS });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export type Db = typeof db;
/** Interactive transaction client type. */
export type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];
