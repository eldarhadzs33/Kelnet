"use client";

import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api-client";

/**
 * POST to a staff endpoint, toast the outcome and refresh the given live queries right away
 * (instead of waiting for the next poll).
 */
export function useStaffAction<TBody = unknown, TResult = unknown>(invalidate: QueryKey[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ url, body }: { url: string; body?: TBody; success?: string }) =>
      api<TResult>(url, { method: "POST", body: body ?? {} }),
    onSuccess: (_data, vars) => {
      if (vars.success) toast.success(vars.success);
    },
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => Promise.all(invalidate.map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}
