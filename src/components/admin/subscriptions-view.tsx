"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/shared/feedback";
import { useNow } from "@/components/shared/elapsed";
import { api } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { SUBSCRIPTION_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { SubscriptionStatus } from "@/generated/prisma/enums";
import { RestaurantStatusPill, SubscriptionPill } from "./pills";
import { daysUntil, expiryText } from "./format";
import { ADMIN_KEYS, type AdminSubscriptionRow } from "./types";

type Filter = "ALL" | SubscriptionStatus;
const FILTERS: Filter[] = ["ALL", "ACTIVE", "TRIAL", "PAST_DUE", "EXPIRED", "CANCELLED"];

export function SubscriptionsView() {
  const q = useQuery({
    queryKey: ADMIN_KEYS.subscriptions,
    queryFn: () => api<{ subscriptions: AdminSubscriptionRow[] }>("/api/admin/subscriptions"),
  });
  const now = useNow(60_000);
  const [filter, setFilter] = useState<Filter>("ALL");
  const all = q.data?.subscriptions;
  const rows = useMemo(() => (all ?? []).filter((s) => filter === "ALL" || s.status === filter), [all, filter]);

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const s of all ?? []) c.set(s.status, (c.get(s.status) ?? 0) + 1);
    return c;
  }, [all]);
  const mrr = (all ?? [])
    .filter((s) => s.status === "ACTIVE" && new Date(s.expiresAt) > now)
    .reduce((sum, s) => sum + s.monthlyPriceMinor, 0);

  return (
    <>
      <PageHeader
        title="Pretplate"
        description={
          all ? (
            <span suppressHydrationWarning>
              Mjesečni prihod od aktivnih pretplata: <strong className="num text-foreground">{formatMoney(mrr)}</strong>
              . Sortirano po datumu isteka.
            </span>
          ) : (
            "Sortirano po datumu isteka."
          )
        }
      />

      <ToggleGroup
        type="single"
        variant="outline"
        value={filter}
        onValueChange={(v) => v && setFilter(v as Filter)}
        aria-label="Status pretplate"
        className="flex-wrap"
      >
        {FILTERS.map((f) => (
          <ToggleGroupItem key={f} value={f} className="px-3">
            {f === "ALL" ? "Sve" : SUBSCRIPTION_STATUS_LABEL[f]}
            {all ? (
              <span className="num ml-1 text-muted-foreground">{f === "ALL" ? all.length : (counts.get(f) ?? 0)}</span>
            ) : null}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {!all ? (
        <Skeleton className="h-72 rounded-xl" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="Nema pretplata s ovim statusom"
          description="Odaberite drugi status iznad."
          className="rounded-xl border border-dashed"
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-48">Objekat</TableHead>
                <TableHead>Pretplata</TableHead>
                <TableHead className="text-right">Mjesečno</TableHead>
                <TableHead>Početak</TableHead>
                <TableHead>Važi do</TableHead>
                <TableHead>Probni period do</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s) => {
                const days = daysUntil(s.expiresAt, now);
                const current = s.status === "ACTIVE" || s.status === "TRIAL";
                const warn = (current && days <= 14) || s.status === "PAST_DUE";
                return (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <Link href={`/admin/restaurants/${s.restaurant.id}`} className="font-medium hover:underline">
                          {s.restaurant.name}
                        </Link>
                        {s.restaurant.status !== "ACTIVE" ? (
                          <RestaurantStatusPill status={s.restaurant.status} />
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <SubscriptionPill status={s.status} />
                    </TableCell>
                    <TableCell className="num text-right">{formatMoney(s.monthlyPriceMinor)}</TableCell>
                    <TableCell className="num">{formatDate(s.startDate)}</TableCell>
                    <TableCell>
                      <span className="num block">{formatDate(s.expiresAt)}</span>
                      {current || s.status === "PAST_DUE" ? (
                        <span
                          className={cn("text-xs", warn ? "font-medium text-destructive" : "text-muted-foreground")}
                          suppressHydrationWarning
                        >
                          {expiryText(s.expiresAt, now)}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="num">{s.trialEndsAt ? formatDate(s.trialEndsAt) : "Nema"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
