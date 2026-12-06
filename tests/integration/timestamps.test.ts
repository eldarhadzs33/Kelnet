import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { requireCustomer } from "@/server/services/customer-session.service";
import { codeOf, guest } from "./helpers";

/**
 * Regression: @prisma/adapter-pg writes and reads timestamptz as if the Postgres session were UTC.
 * With the container's TZ=Europe/Sarajevo every stored instant was an hour early while the app
 * still looked consistent, so expiry set or checked on the database side was off by an hour.
 */
describe("timestamps", () => {
  it("a Date written by the app is the same instant Postgres calls now()", async () => {
    const written = new Date();
    const [row] = await db.$queryRaw<{ drift: number }[]>`
      SELECT abs(extract(epoch FROM (now() - ${written}::timestamptz)))::float8 AS drift`;
    expect(row!.drift).toBeLessThan(5);
  });

  it("a Date read back from Postgres matches the app clock", async () => {
    const [row] = await db.$queryRaw<{ now: Date }[]>`SELECT now() AS now`;
    expect(Math.abs(row!.now.getTime() - Date.now())).toBeLessThan(5_000);
  });

  it("a guest session expired on the database side is rejected by the app", async () => {
    const { token, customer } = await guest("urban-lounge", 8);
    await db.$executeRaw`
      UPDATE "CustomerSession" SET "expiresAt" = now() - interval '1 minute'
       WHERE id = ${customer.customerSessionId}::uuid`;
    expect(await codeOf(requireCustomer("urban-lounge", token))).toBe("SESSION_EXPIRED");
  });
});
