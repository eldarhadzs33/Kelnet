"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PageHeader } from "@/components/shared/feedback";
import { ChartCard, ColumnChart, DataTable, RankedBars, SegmentedBar } from "@/components/charts/charts";
import { api } from "@/lib/api-client";
import { formatKmAxis, formatMoney } from "@/lib/money";
import { dayKeyLong, dayKeyShort } from "@/lib/time";
import type { Jsonify } from "@/lib/jsonify";
import type { getManagerAnalytics } from "@/server/services/analytics.service";

type Analytics = Jsonify<Awaited<ReturnType<typeof getManagerAnalytics>>>;

export function AnalyticsView() {
  const [days, setDays] = useState("30");
  const q = useQuery({
    queryKey: ["manager", "analytics", days],
    queryFn: () => api<Analytics>(`/api/manager/analytics?days=${days}`),
    placeholderData: keepPreviousData,
  });
  const d = q.data;
  const dim = q.isFetching && !q.isPending;

  return (
    <>
      <PageHeader
        title="Analitika"
        description="Prihod se računa samo iz plaćenih računa. Vrijeme je po lokalnoj zoni (Sarajevo)."
      />

      {d ? (
        <ChartCard
          title="Sedmični prihod"
          description="Ukupno po sedmici, od ponedjeljka do nedjelje, u KM"
          table={
            <DataTable
              head={["Sedmica od", "Računi", "Prihod"]}
              rows={[...d.weekly].reverse().map((w) => [dayKeyLong(w.week), w.bills, formatMoney(w.revenueMinor)])}
            />
          }
        >
          <ColumnChart
            data={d.weekly}
            xKey="week"
            yKey="revenueMinor"
            seriesName="Prihod u sedmici od"
            formatValue={formatMoney}
            formatTick={dayKeyShort}
            formatLabel={dayKeyLong}
            formatAxis={formatKmAxis}
            highlightLast
            height={220}
          />
        </ChartCard>
      ) : (
        <Skeleton className="h-72 rounded-xl" />
      )}

      <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Period">
        <span className="text-sm font-medium">Period</span>
        <ToggleGroup type="single" value={days} onValueChange={(v) => v && setDays(v)} variant="outline" size="sm">
          <ToggleGroupItem value="7">7 dana</ToggleGroupItem>
          <ToggleGroupItem value="14">14 dana</ToggleGroupItem>
          <ToggleGroupItem value="30">30 dana</ToggleGroupItem>
        </ToggleGroup>
        <span className="text-sm text-muted-foreground">Period vrijedi za sve ispod.</span>
      </div>

      {!d ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-72 md:col-span-2" />
        </div>
      ) : (
        <div className={dim ? "space-y-6 opacity-70 transition-opacity" : "space-y-6"}>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Kpi label="Prihod" value={formatMoney(d.totals.revenueMinor)} />
            <Kpi label="Plaćeni računi" value={String(d.totals.bills)} />
            <Kpi label="Završene narudžbe" value={String(d.totals.completedOrders)} />
            <Kpi label="Prosječan račun" value={formatMoney(d.totals.averageBillMinor)} />
            <Kpi label="Odbijene ili otkazane" value={String(d.totals.rejectedOrCancelled)} />
          </dl>

          <ChartCard
            title="Prihod po danu"
            description={`Posljednjih ${d.days} dana, u KM`}
            table={
              <DataTable
                head={["Datum", "Računi", "Prihod"]}
                rows={[...d.daily].reverse().map((r) => [dayKeyLong(r.day), r.bills, formatMoney(r.revenueMinor)])}
              />
            }
          >
            <ColumnChart
              data={d.daily}
              xKey="day"
              yKey="revenueMinor"
              seriesName="Prihod"
              formatValue={formatMoney}
              formatTick={dayKeyShort}
              formatLabel={dayKeyLong}
              formatAxis={formatKmAxis}
              height={260}
            />
          </ChartCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Narudžbe po satu"
              description="Dostavljene narudžbe prema satu prijema"
              table={
                <DataTable
                  head={["Sat", "Narudžbe"]}
                  rows={d.hourly.map((h) => [`${String(h.hour).padStart(2, "0")}:00`, h.orders])}
                />
              }
            >
              <ColumnChart
                data={d.hourly.map((h) => ({ hour: `${String(h.hour).padStart(2, "0")}h`, orders: h.orders }))}
                xKey="hour"
                yKey="orders"
                seriesName="Narudžbe"
                formatValue={(v) => `${v} narudžbi`}
                height={220}
              />
            </ChartCard>
            <ChartCard title="Način plaćanja" description="Iznos naplaćen gotovinom i karticom">
              <SegmentedBar
                parts={d.payments.map((p) => ({
                  key: p.method,
                  label: p.method === "CASH" ? "Gotovina" : "Kartica",
                  value: p.amountMinor,
                  display: `${formatMoney(p.amountMinor)}, ${p.count} računa`,
                  color: p.method === "CASH" ? "var(--viz-1)" : "var(--viz-2)",
                  ink: p.method === "CASH" ? "#ffffff" : "#0b0b0b",
                }))}
              />
            </ChartCard>
          </div>

          <ChartCard
            title="Najprodavaniji proizvodi"
            description="Broj prodanih komada u periodu"
            table={
              <DataTable
                head={["Proizvod", "Komada", "Prihod"]}
                rows={d.topProducts.map((p) => [p.name, p.quantity, formatMoney(p.revenueMinor)])}
              />
            }
          >
            <RankedBars
              rows={d.topProducts.map((p) => ({ key: p.productId, label: p.name, value: p.quantity }))}
              formatValue={(v) => `${v} kom`}
            />
          </ChartCard>
        </div>
      )}
    </>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tracking-tight">{value}</dd>
    </div>
  );
}
