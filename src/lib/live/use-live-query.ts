"use client";

import { useQuery, type QueryKey, type UseQueryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

/**
 * Near-real-time synchronisation layer.
 *
 * Today: short polling with TanStack Query. The database is the single source of truth – every
 * poll returns a full snapshot, so after a connection drop the next successful poll restores the
 * exact current state. Polling pauses while the tab is hidden (refetchIntervalInBackground: false)
 * and resumes immediately on focus/reconnect.
 *
 * Tomorrow: swap the transport (SSE/WebSocket push → queryClient.invalidateQueries) inside this
 * module without touching any screen.
 */
export const LIVE_INTERVAL_MS = Number(process.env.NEXT_PUBLIC_POLL_INTERVAL_MS ?? 1500) || 1500;

export const LIVE_SPEED = {
  /** operational dashboards: waiter, kitchen, bar, customer tracking */
  fast: LIVE_INTERVAL_MS,
  /** management screens */
  slow: Math.max(LIVE_INTERVAL_MS * 6, 10_000),
} as const;

export function useLiveQuery<T>(
  key: QueryKey,
  url: string | null,
  options: { speed?: keyof typeof LIVE_SPEED; enabled?: boolean } & Omit<
    UseQueryOptions<T>,
    "queryKey" | "queryFn" | "enabled"
  > = {},
) {
  const { speed = "fast", enabled = true, ...rest } = options;
  return useQuery<T>({
    queryKey: key,
    queryFn: ({ signal }) => api<T>(url!, { signal }),
    enabled: enabled && Boolean(url),
    refetchInterval: LIVE_SPEED[speed],
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 0,
    ...rest,
  });
}
