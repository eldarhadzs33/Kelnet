"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  CalendarClock,
  CheckCheck,
  ChefHat,
  CircleDashed,
  HandPlatter,
  Receipt,
  Sparkles,
  Users,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EmptyState } from "@/components/shared/feedback";
import { Elapsed } from "@/components/shared/elapsed";
import { TABLE_STATUS_STYLE, TableStatusPill } from "@/components/shared/status";
import { useLiveQuery } from "@/lib/live/use-live-query";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useStaffAction } from "@/components/staff/use-staff-action";
import { TableSheet } from "./table-sheet";
import { WAITER_KEYS, type WaiterAlertData, type WaiterOverview, type WaiterTable } from "./types";

type Filter = "all" | "mine" | "attention" | "occupied" | "free";

const ALERT_STYLE: Record<WaiterAlertData["kind"], { icon: LucideIcon; color: string }> = {
  NEW_ORDER: { icon: Sparkles, color: "var(--status-new)" },
  READY: { icon: HandPlatter, color: "var(--status-ready)" },
  CALL_WAITER: { icon: BellRing, color: "var(--status-occupied)" },
  BILL: { icon: Receipt, color: "var(--status-bill)" },
};

const needsAttention = (t: WaiterTable) =>
  t.status === "NEW_ORDER" || t.status === "READY" || t.status === "BILL_REQUESTED" || t.openCallCount > 0;

export function WaiterDashboard() {
  const overview = useLiveQuery<WaiterOverview>(WAITER_KEYS.overview, "/api/staff/waiter/overview");
  const data = overview.data;
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | null>(null);

  useAlertToasts(data?.alerts, setSelected);

  const tables = useMemo(() => {
    const all = data?.tables ?? [];
    switch (filter) {
      case "mine":
        return all.filter((t) => t.section.mine);
      case "attention":
        return all.filter(needsAttention);
      case "occupied":
        return all.filter((t) => t.status !== "FREE");
      case "free":
        return all.filter((t) => t.status === "FREE");
      default:
        return all;
    }
  }, [data?.tables, filter]);

  if (!data) {
    return overview.isError ? (
      <EmptyState
        icon={WifiOff}
        title="Pregled se nije učitao"
        description="Provjerite vezu. Pokušavam ponovo automatski."
      />
    ) : (
      <div className="space-y-4 p-4" aria-busy>
        <div className="grid grid-cols-3 gap-2 lg:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const c = data.counters;
  const attentionCount = data.tables.filter(needsAttention).length;

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-3 sm:p-5">
      {overview.isError ? (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive"
        >
          <WifiOff className="size-4" aria-hidden />
          Veza sa serverom je prekinuta. Prikazano je posljednje poznato stanje.
        </p>
      ) : null}

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
        <Counter label="Nove narudžbe" value={c.pendingOrders} color="var(--status-new)" icon={Sparkles} />
        <Counter label="U pripremi" value={c.inPreparationOrders} color="var(--status-prep)" icon={ChefHat} />
        <Counter label="Spremno" value={c.readyOrders} color="var(--status-ready)" icon={HandPlatter} />
        <Counter label="Pozivi" value={c.callRequests} color="var(--status-occupied)" icon={BellRing} />
        <Counter label="Računi" value={c.billRequests} color="var(--status-bill)" icon={Receipt} />
        <Counter label="Slobodni stolovi" value={`${c.freeTables}/${data.tables.length}`} icon={CircleDashed} />
        <Counter label="Zauzeti stolovi" value={c.occupiedTables} icon={Users} />
        <Counter label="Dostavljeno danas" value={c.completedToday} icon={CheckCheck} />
      </dl>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="tables-heading" className="order-2 space-y-3 lg:order-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="tables-heading" className="text-lg font-semibold">
              Stolovi
            </h2>
            <ToggleGroup
              type="single"
              value={filter}
              onValueChange={(v) => v && setFilter(v as Filter)}
              variant="outline"
              size="sm"
              aria-label="Filter stolova"
            >
              <ToggleGroupItem value="all">Svi</ToggleGroupItem>
              {data.shift.myTables && !data.shift.onlyMine ? (
                <ToggleGroupItem value="mine">
                  Moji ({data.tables.filter((t) => t.section.mine).length})
                </ToggleGroupItem>
              ) : null}
              <ToggleGroupItem value="attention">Pažnja ({attentionCount})</ToggleGroupItem>
              <ToggleGroupItem value="occupied">Zauzeti</ToggleGroupItem>
              <ToggleGroupItem value="free">Slobodni</ToggleGroupItem>
            </ToggleGroup>
          </div>
          {data.shift.configured && data.shift.names.length === 0 ? (
            <p className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm text-muted-foreground">
              <CalendarClock className="size-4" aria-hidden />
              Nijedna smjena trenutno ne traje, pa su prikazani svi stolovi.
            </p>
          ) : null}
          {data.shift.names.length > 0 ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border bg-card px-3 py-2 text-sm">
              <CalendarClock className="size-4 text-muted-foreground" aria-hidden />
              <span className="text-muted-foreground">Smjena: {data.shift.names.join(", ")}</span>
              <span aria-hidden className="text-muted-foreground">
                ·
              </span>
              {data.shift.myTables ? (
                <span className="font-medium">
                  Vaši stolovi: <span className="num">{data.shift.myTables}</span>
                </span>
              ) : (
                <span className="text-muted-foreground">
                  Nemate dodijeljen rejon u ovoj smjeni, pa su prikazani svi stolovi.
                </span>
              )}
            </p>
          ) : null}
          {tables.length === 0 ? (
            <EmptyState
              icon={CheckCheck}
              title={filter === "attention" ? "Nijedan sto ne traži pažnju" : "Nema stolova za prikaz"}
              description={filter === "attention" ? "Nove narudžbe i pozivi pojavit će se ovdje." : undefined}
              className="rounded-xl border border-dashed"
            />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {tables.map((t) => (
                <li key={t.id}>
                  <TableCard table={t} onOpen={() => setSelected(t.id)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside aria-labelledby="alerts-heading" className="order-1 lg:order-2">
          <div className="space-y-3 lg:sticky lg:top-20">
            <h2 id="alerts-heading" className="text-lg font-semibold">
              Zahtjevi{" "}
              <span className="num text-muted-foreground">
                {data.alerts.length > 0 ? `(${data.alerts.length})` : ""}
              </span>
            </h2>
            <AlertList alerts={data.alerts} onOpen={setSelected} />
          </div>
        </aside>
      </div>

      <TableSheet tableId={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function Counter({
  label,
  value,
  color,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  color?: string;
  icon: LucideIcon;
}) {
  const active = typeof value === "number" && value > 0 && color;
  return (
    <div
      className="flex flex-col justify-between gap-1 rounded-xl border bg-card px-3 py-2.5"
      style={active ? { borderColor: `color-mix(in oklab, ${color} 45%, transparent)` } : undefined}
    >
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" style={active ? { color } : undefined} aria-hidden />
        <span className="truncate">{label}</span>
      </dt>
      <dd className="num text-2xl leading-none font-semibold" style={active ? { color } : undefined}>
        {value}
      </dd>
    </div>
  );
}

function TableCard({ table: t, onOpen }: { table: WaiterTable; onOpen: () => void }) {
  const { color } = TABLE_STATUS_STYLE[t.status];
  const free = t.status === "FREE";
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "group relative flex h-full min-h-36 w-full flex-col overflow-hidden rounded-xl border bg-card p-3 text-left transition-shadow hover:shadow-md",
        free && "border-dashed bg-transparent",
        t.section.mine && "ring-2 ring-primary/50",
      )}
      aria-label={`Sto ${t.number}${t.section.mine ? ", vaš rejon" : ""}`}
    >
      {!free ? <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: color }} aria-hidden /> : null}
      <div className="flex items-start justify-between gap-2">
        <span className={cn("num text-3xl leading-none font-semibold tracking-tight", free && "text-muted-foreground")}>
          {t.number}
        </span>
        <div className="flex gap-1">
          {t.openCallCount > 0 ? (
            <span
              className="grid size-7 place-items-center rounded-full text-white"
              style={{ backgroundColor: "var(--status-occupied)" }}
              title="Gost poziva konobara"
            >
              <BellRing className="size-3.5" aria-label="Poziv konobara" />
            </span>
          ) : null}
          {t.billRequested ? (
            <span
              className="grid size-7 place-items-center rounded-full text-white"
              style={{ backgroundColor: "var(--status-bill)" }}
              title="Traži račun"
            >
              <Receipt className="size-3.5" aria-label="Traži račun" />
            </span>
          ) : null}
        </div>
      </div>
      <p className="mt-1 truncate text-xs text-muted-foreground">
        {t.name === `Sto ${t.number}` ? `${t.capacity} mjesta` : `${t.name}, ${t.capacity} mjesta`}
      </p>
      {t.section.names.length > 0 ? (
        <p className={cn("truncate text-xs", t.section.mine ? "font-medium text-primary" : "text-muted-foreground")}>
          {t.section.mine ? "Vaš sto" : t.section.names.join(", ")}
        </p>
      ) : null}
      <div className="mt-auto space-y-2 pt-3">
        <TableStatusPill status={t.status} className="max-w-full" />
        {!free ? (
          <div className="flex items-end justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {t.activeOrderCount > 0
                ? `${t.activeOrderCount} aktivn${t.activeOrderCount === 1 ? "a" : "e"}`
                : "Bez aktivnih"}
              {t.lastActivityAt ? (
                <>
                  <br />
                  <Elapsed since={t.lastActivityAt} />
                </>
              ) : null}
            </span>
            {t.billTotalMinor > 0 ? (
              <span className="num text-sm font-semibold text-foreground">{formatMoney(t.billTotalMinor)}</span>
            ) : null}
          </div>
        ) : null}
      </div>
    </button>
  );
}

function AlertList({ alerts, onOpen }: { alerts: WaiterAlertData[]; onOpen: (tableId: string) => void }) {
  const action = useStaffAction([["waiter"]]);
  if (alerts.length === 0) {
    return (
      <div className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        Nema otvorenih zahtjeva. Nove narudžbe, pozivi i računi pojavit će se ovdje.
      </div>
    );
  }
  return (
    <ul className="max-h-[50vh] space-y-2 overflow-y-auto lg:max-h-[calc(100dvh-14rem)]" aria-live="polite">
      {alerts.map((a) => {
        const { icon: Icon, color } = ALERT_STYLE[a.kind];
        const quick =
          a.kind === "NEW_ORDER" && a.orderId
            ? {
                label: "Prihvati",
                url: `/api/staff/orders/${a.orderId}/accept`,
                success: `Narudžba prihvaćena (sto ${a.tableNumber})`,
              }
            : a.kind === "READY" && a.orderId
              ? {
                  label: "Dostavljeno",
                  url: `/api/staff/orders/${a.orderId}/deliver`,
                  success: `Dostavljeno na sto ${a.tableNumber}`,
                }
              : a.kind === "CALL_WAITER" && a.requestId
                ? {
                    label: "Riješeno",
                    url: `/api/staff/service-requests/${a.requestId}/resolve`,
                    success: "Poziv riješen",
                  }
                : null;
        return (
          <li
            key={a.id}
            className="flex items-center gap-3 rounded-xl border bg-card p-2.5 pl-3"
            style={{ borderLeft: `4px solid ${color}` }}
          >
            <button
              type="button"
              onClick={() => onOpen(a.tableId)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <Icon className="size-5 shrink-0" style={{ color }} aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  <span className="num">Sto {a.tableNumber}</span>
                  <span className="font-normal text-muted-foreground">, {a.title}</span>
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {a.detail ? `${a.detail}, ` : ""}
                  <Elapsed since={a.createdAt} />
                </p>
              </div>
            </button>
            {quick ? (
              <Button
                size="sm"
                variant={a.kind === "CALL_WAITER" ? "outline" : "default"}
                disabled={action.isPending}
                onClick={() => action.mutate({ url: quick.url, success: quick.success })}
              >
                {quick.label}
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => onOpen(a.tableId)}>
                Naplati
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Toast for alerts that appeared since the previous poll. Visual only: the spec excludes sound
 * notifications; the alert list itself stays visible until each request is handled.
 */
function useAlertToasts(alerts: WaiterAlertData[] | undefined, open: (tableId: string) => void) {
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!alerts) return;
    const ids = new Set(alerts.map((a) => a.id));
    if (seen.current === null) {
      seen.current = ids; // first load: no toasts for what was already there
      return;
    }
    const fresh = alerts.filter((a) => !seen.current!.has(a.id));
    seen.current = ids;
    if (fresh.length === 0) return;
    for (const a of fresh.slice(0, 4)) {
      const show = a.kind === "BILL" || a.kind === "CALL_WAITER" ? toast.warning : toast.info;
      show(`Sto ${a.tableNumber}: ${a.title}`, {
        description: a.detail ?? undefined,
        action: { label: "Otvori", onClick: () => open(a.tableId) },
      });
    }
  }, [alerts, open]);
}
