"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Building2, CheckCheck, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/shared/feedback";
import { useNow } from "@/components/shared/elapsed";
import { api } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { formatDate, formatLongDate } from "@/lib/time";
import { cn } from "@/lib/utils";
import { RestaurantMark, RestaurantStatusPill, SubscriptionPill } from "./pills";
import { daysUntil, expiryText } from "./format";
import { ADMIN_KEYS, type AdminOverviewData } from "./types";

export function AdminOverview() {
  const q = useQuery({
    queryKey: ADMIN_KEYS.overview,
    queryFn: () => api<AdminOverviewData>("/api/admin/overview"),
    refetchInterval: 30_000,
  });
  const now = useNow(60_000);
  const d = q.data;

  return (
    <>
      <PageHeader
        title="Pregled platforme"
        description={<span suppressHydrationWarning>{formatLongDate()}</span>}
        actions={
          <Button asChild>
            <Link href="/admin/restaurants?novi=1">
              <Plus />
              Novi objekat
            </Link>
          </Button>
        }
      />

      {!d ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy>
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className={i < 4 ? "h-28" : "h-72 sm:col-span-2"} />
          ))}
        </div>
      ) : (
        <>
          <section aria-label="Ključni brojevi" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-ink p-5 text-white sm:col-span-2 lg:col-span-1">
              <p className="text-sm text-white/70">Mjesečni prihod od pretplata</p>
              <p className="num mt-2 text-4xl font-semibold tracking-tight">{formatMoney(d.mrrMinor)}</p>
              <p className="mt-3 text-sm text-white/70">Aktivne plaćene pretplate. Probni period nije uključen.</p>
            </div>
            <Tile
              icon={Building2}
              label="Objekti"
              value={String(d.totalRestaurants)}
              hint={`${d.activeRestaurants} aktivno, ${d.inactiveRestaurants} neaktivno`}
            />
            <Tile
              icon={BadgeCheck}
              label="Važeće pretplate"
              value={String(d.activeSubscriptions)}
              hint="Aktivne i u probnom periodu"
            />
            <Tile
              icon={CheckCheck}
              label="Završene narudžbe"
              value={d.completedOrders.toLocaleString("bs-BA")}
              hint="Dostavljene, svi objekti ukupno"
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-xl border bg-card">
              <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
                <div>
                  <h2 className="font-semibold">Novi objekti</h2>
                  <p className="text-sm text-muted-foreground">Zadnje registracije na platformi</p>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/restaurants">Svi objekti</Link>
                </Button>
              </header>
              {d.recent.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="Još nema objekata"
                  description="Registrujte prvi restoran ili kafić."
                />
              ) : (
                <ul className="divide-y">
                  {d.recent.map((r) => (
                    <li key={r.id}>
                      <Link
                        href={`/admin/restaurants/${r.id}`}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                      >
                        <RestaurantMark name={r.name} color={r.primaryColor} logoUrl={r.logoUrl} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{r.name}</span>
                          <span className="block truncate text-sm text-muted-foreground">
                            {r.city ? `${r.city}, ` : ""}registrovan {formatDate(r.createdAt)}
                          </span>
                        </span>
                        <span className="flex flex-col items-end gap-1">
                          <RestaurantStatusPill status={r.status} />
                          {r.subscriptionStatus ? <SubscriptionPill status={r.subscriptionStatus} /> : null}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border bg-card">
              <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
                <div>
                  <h2 className="font-semibold">Pretplate za pregled</h2>
                  <p className="text-sm text-muted-foreground">Kasne, istekle ili ističu u narednih 14 dana</p>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/subscriptions">Sve pretplate</Link>
                </Button>
              </header>
              {d.attention.length === 0 ? (
                <EmptyState
                  icon={BadgeCheck}
                  title="Sve pretplate su uredne"
                  description="Nijedna pretplata ne kasni niti ističe u naredne dvije sedmice."
                />
              ) : (
                <ul className="divide-y">
                  {d.attention.map((s) => {
                    const late = daysUntil(s.expiresAt, now) < 0 || s.status === "PAST_DUE";
                    return (
                      <li key={s.restaurantId}>
                        <Link
                          href={`/admin/restaurants/${s.restaurantId}`}
                          className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{s.name}</span>
                            <span
                              className={cn("block text-sm", late ? "text-destructive" : "text-muted-foreground")}
                              suppressHydrationWarning
                            >
                              {formatMoney(s.monthlyPriceMinor)} mjesečno, {expiryText(s.expiresAt, now)} (
                              {formatDate(s.expiresAt)})
                            </span>
                          </span>
                          <SubscriptionPill status={s.status} />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}

function Tile({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border bg-card p-4">
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden />
        {label}
      </p>
      <p className="num text-3xl font-semibold tracking-tight">{value}</p>
      <p className="mt-auto text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
