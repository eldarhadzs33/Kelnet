"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { Jsonify } from "@/lib/jsonify";
import { useLiveQuery } from "@/lib/live/use-live-query";
import type { PublicMenu } from "@/server/services/menu.service";
import type { CustomerState } from "@/server/services/customer-session.service";

export type MenuData = Jsonify<PublicMenu>;
export type CustomerStateData = Jsonify<CustomerState>;
export type MenuProduct = MenuData["categories"][number]["products"][number];

export function useMenu(slug: string, initialData?: MenuData | null) {
  return useQuery({
    queryKey: ["menu", slug],
    queryFn: () => api<MenuData>(`/api/r/${slug}/menu`),
    initialData: initialData ?? undefined,
    staleTime: 15_000,
    // Availability can change during service – refresh periodically.
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
}

export function useCustomerState(slug: string) {
  return useLiveQuery<CustomerStateData>(["customer-state", slug], `/api/r/${slug}/session`);
}

export function useCustomerMutation<TBody, TResult = unknown>(slug: string, path: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: TBody) => api<TResult>(`/api/r/${slug}/${path}`, { method: "POST", body }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["customer-state", slug] }),
  });
}
