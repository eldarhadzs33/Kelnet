/**
 * Creates (or resets) the platform super administrator WITHOUT any demo data. Use this on a fresh
 * production database instead of `npm run db:seed`.
 *
 *   npm run admin:create -- --email you@example.com --name "Ime Prezime" [--password '...']
 *
 * Without --password a strong random one is generated and printed once.
 * Re-running with an existing email resets that account's password.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { PG_SESSION_OPTIONS } from "../src/server/pg-session";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const name = arg("name")?.trim();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) {
    console.error('Usage: npm run admin:create -- --email you@example.com --name "Ime Prezime" [--password "..."]');
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");

  const given = arg("password");
  if (given !== undefined && given.length < 12) {
    console.error("The password must have at least 12 characters.");
    process.exit(1);
  }
  const password = given ?? randomBytes(15).toString("base64url");

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, options: PG_SESSION_OPTIONS }),
  });
  try {
    const passwordHash = await hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    // The admin screens read these defaults; harmless to create when missing.
    await prisma.platformSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
    const existing = await prisma.user.findUnique({ where: { email } });
    await prisma.user.upsert({
      where: { email },
      create: { email, name, passwordHash, isSuperAdmin: true },
      update: { name, passwordHash, isSuperAdmin: true, active: true },
    });
    console.log(`\n${existing ? "Updated" : "Created"} super admin ${email}`);
    if (given === undefined) console.log(`Password (shown once, change it after signing in): ${password}`);
    console.log("");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
