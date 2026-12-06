"use client";

import Link from "next/link";
import { ArrowUpRight, Hourglass, TableProperties, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/feedback";
import { OrderStatusPill } from "@/components/shared/status";
import { ChartCard, ColumnChart, DataTable, RankedBars, SegmentedBar } from "@/components/charts/charts";
import { useLiveQuery } from "@/lib/live/use-live-query";
import { formatKmAxis, formatMoney } from "@/lib/money";
import { dayKeyLong, dayKeyShort, formatLongDate, formatTime } from "@/lib/time";
import type { Jsonify } from "@/lib/jsonify";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { getManagerOverview } from "@/server/services/analytics.service";

type Overview = Jsonify<Awaited<ReturnType<typeof getManagerOverview>>>;

export function ManagerOverview() {
  const q = useLiveQuery<Overview>(["manager", "overview"], "/api/manager/overview", { speed: "slow" });
  const d = q.data;

  return (
    <>
      <PageHeader
        title="Pregled"
        description={<span suppressHydrationWarning>{formatLongDate()}. Prihod uključuje samo plaćene račune.</span>}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/manager/analytics">
              Detaljna analitika
              <ArrowUpRight />
            </Link>
          </Button>
        }
      />
      {!d ? (
        <div className="grid gap-4 md:grid-cols-4" aria-busy>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className={i < 4 ? "h-28" : "h-64 md:col-span-2"} />
          ))}
        </div>
      ) : (
        <>
          <section aria-label="Danas" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-ink p-5 text-white sm:col-span-2 lg:col-span-1 lg:row-span-2 lg:flex lg:flex-col lg:justify-between">
              <p className="text-sm text-white/70">Prihod danas</p>
              <p className="mt-2 text-5xl font-semibold tracking-tight">{formatMoney(d.today.revenueMinor)}</p>
              <p className="mt-3 text-sm text-white/70">
                {d.today.paidBills} {d.today.paidBills === 1 ? "plaćen račun" : "plaćenih računa"}
              </p>
            </div>
            <Tile label="Završene narudžbe danas" value={String(d.today.completedOrders)} />
            <Tile label="Prosječan račun danas" value={formatMoney(d.today.averageBillMinor)} />
            <Tile label="Plaćeni računi danas" value={String(d.today.paidBills)} />
            <Tile
              label="Aktivni stolovi"
              value={String(d.live.activeTables)}
              icon={TableProperties}
              hint="Otvorene posjete u ovom trenutku"
            />
            <Tile
              label="Otvoreno, još nije plaćeno"
              value={formatMoney(d.live.openOrderValueMinor)}
              icon={Wallet}
              hint="Prihvaćene narudžbe na otvorenim stolovima"
            />
            <Tile
              label="Čeka odobrenje"
              value={String(d.live.pendingOrders)}
              icon={Hourglass}
              hint={d.live.pendingOrders > 0 ? "Konobar treba prihvatiti" : "Sve narudžbe su obrađene"}
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              className="lg:col-span-2"
              title="Prihod po danu"
              description="Posljednjih 30 dana, plaćeni računi u KM. Današnji dan je istaknut."
              dimmed={q.isFetching && !q.isPending}
              table={
                <DataTable
                  head={["Datum", "Računi", "Prihod"]}
                  rows={[...d.trend].reverse().map((r) => [dayKeyLong(r.day), r.bills, formatMoney(r.revenueMinor)])}
                />
              }
            >
              <ColumnChart
                data={d.trend}
                xKey="day"
                yKey="revenueMinor"
                seriesName="Prihod"
                formatValue={formatMoney}
                formatTick={dayKeyShort}
                formatLabel={dayKeyLong}
                formatAxis={formatKmAxis}
                highlightLast
                height={260}
              />
            </ChartCard>

            <ChartCard title="Način plaćanja" description="Posljednjih 30 dana">
              <SegmentedBar
                parts={d.payments.map((p) => ({
                  key: p.method,
                  label: p.method === "CASH" ? "Gotovina" : "Kartica",
                  value: p.amountMinor,
                  display: formatMoney(p.amountMinor),
                  color: p.method === "CASH" ? "var(--viz-1)" : "var(--viz-2)",
                  ink: p.method === "CASH" ? "#ffffff" : "#0b0b0b",
                }))}
              />
              <dl className="mt-6 grid grid-cols-2 gap-3 text-sm">
                {d.payments.map((p) => (
                  <div key={p.method} className="rounded-lg bg-muted px-3 py-2">
                    <dt className="text-muted-foreground">{p.method === "CASH" ? "Gotovina" : "Kartica"}</dt>
                    <dd className="font-medium">{p.count} računa</dd>
                  </div>
                ))}
              </dl>
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Najprodavaniji proizvodi"
              description="Posljednjih 30 dana, broj prodanih komada"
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

            <section className="rounded-xl border bg-card p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold">Posljednje narudžbe</h2>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/manager/orders">Sve narudžbe</Link>
                </Button>
              </div>
              <ul className="divide-y">
                {d.recentOrders.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="num w-14 font-semibold">#{o.orderNumber}</span>
                    <span className="num w-14 text-muted-foreground">Sto {o.tableNumber}</span>
                    <span className="num hidden w-12 text-muted-foreground sm:inline">{formatTime(o.createdAt)}</span>
                    <OrderStatusPill status={o.status as OrderStatus} className="mr-auto" />
                    <span className="num font-medium">{formatMoney(o.totalMinor)}</span>
                  </li>
                ))}
              </ul>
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
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border bg-card p-4">
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {Icon ? <Icon className="size-4" aria-hidden /> : null}
        {label}
      </p>
      <p className="text-2xl font-semibold tracking-tight">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
