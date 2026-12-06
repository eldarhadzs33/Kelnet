import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkRateLimit, clientIp, rateLimit, resetRateLimits } from "@/server/rate-limit";
import { AppError } from "@/lib/errors";

describe("sliding-window rate limiter", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    delete process.env.DISABLE_RATE_LIMIT;
  });

  it("allows up to the limit, then blocks", () => {
    for (let i = 0; i < 3; i++) expect(checkRateLimit("k", 3, 60_000)).toBe(true);
    expect(checkRateLimit("k", 3, 60_000)).toBe(false);
  });
  it("frees capacity as old hits leave the window", () => {
    for (let i = 0; i < 3; i++) checkRateLimit("k", 3, 60_000);
    vi.advanceTimersByTime(60_001);
    expect(checkRateLimit("k", 3, 60_000)).toBe(true);
  });
  it("keeps keys independent (per session / IP)", () => {
    expect(checkRateLimit("a", 1, 60_000)).toBe(true);
    expect(checkRateLimit("b", 1, 60_000)).toBe(true);
    expect(checkRateLimit("a", 1, 60_000)).toBe(false);
  });
  it("throws a 429 AppError from rateLimit()", () => {
    rateLimit("x", 1, 60_000);
    try {
      rateLimit("x", 1, 60_000);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).status).toBe(429);
    }
  });
  it("can be disabled for automated end-to-end runs", () => {
    process.env.DISABLE_RATE_LIMIT = "true";
    for (let i = 0; i < 5; i++) expect(() => rateLimit("y", 1, 60_000)).not.toThrow();
  });
  it("reads the client IP from proxy headers", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "192.168.0.23, 10.0.0.1" }))).toBe("192.168.0.23");
    expect(clientIp(new Headers({ "x-real-ip": "192.168.0.40" }))).toBe("192.168.0.40");
    expect(clientIp(new Headers())).toBe("local");
  });
});
