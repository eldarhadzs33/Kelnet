"use client";

import { useEffect, useState } from "react";
import { formatElapsed, minutesSince } from "@/lib/time";

/** Re-renders every 20 s so waiting times stay current between polls. */
export function useNow(intervalMs = 20_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function Elapsed({ since, className }: { since: string | Date; className?: string }) {
  const now = useNow();
  return (
    <time dateTime={new Date(since).toISOString()} className={className} suppressHydrationWarning>
      {formatElapsed(since, now)}
    </time>
  );
}

/** Wait-time urgency: 0 normal, 1 attention (≥10 min), 2 late (≥20 min). */
export function urgency(since: string | Date, now: Date, warn = 10, late = 20): 0 | 1 | 2 {
  const m = minutesSince(since, now);
  return m >= late ? 2 : m >= warn ? 1 : 0;
}
