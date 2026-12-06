"use client";

import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";

type Method = "POST" | "PUT" | "DELETE";

/** Mutation for management screens: toast on success/error and refresh the affected lists. */
export function useManagerMutation<TResult = unknown>(invalidate: QueryKey[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      url,
      method = "POST",
      body,
    }: {
      url: string;
      method?: Method;
      body?: unknown;
      success?: string;
      silent?: boolean;
    }) =>
      api<TResult>(url, {
        method,
        body: body instanceof FormData ? body : (body ?? (method === "DELETE" ? undefined : {})),
      }),
    onSuccess: (_d, v) => {
      if (v.success) toast.success(v.success);
    },
    onError: (error, v) => {
      if (!v.silent) toast.error(errorMessage(error));
    },
    onSettled: () => Promise.all(invalidate.map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}
