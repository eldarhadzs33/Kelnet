import "server-only";
import { AppError } from "@/lib/errors";

/**
 * Simple in-memory sliding-window rate limiter.
 * Good enough for a single-instance prototype; replace with Redis/Postgres when scaling out
 * (documented in docs/SECURITY.md).
 */
const buckets = new Map<string, number[]>();
let lastSweep = Date.now();

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, hits] of buckets) {
    if (hits.length === 0 || now - hits[hits.length - 1]! > 15 * 60_000) buckets.delete(key);
  }
}

export function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  sweep(now);
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  return true;
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  message = "Previše zahtjeva. Pokušajte ponovo za nekoliko trenutaka.",
): void {
  if (process.env.DISABLE_RATE_LIMIT === "true") return;
  if (!checkRateLimit(key, limit, windowMs)) throw new AppError("RATE_LIMITED", message);
}

/** Test helper. */
export function resetRateLimits() {
  buckets.clear();
}

export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? "local";
}
