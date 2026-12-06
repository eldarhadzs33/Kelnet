"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCheck,
  Circle,
  CircleDot,
  ClipboardList,
  Flame,
  History,
  LayoutGrid,
  Loader2,
  MessageSquareText,
  PackageX,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useNow, urgency } from "@/components/shared/elapsed";
import { api, errorMessage } from "@/lib/api-client";
import { useLiveQuery } from "@/lib/live/use-live-query";
import { STATION_LABEL } from "@/lib/labels";
import { formatElapsed, formatTime, minutesSince } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { PreparationStation } from "@/generated/prisma/enums";
import type { BoardColumn, BoardTicket } from "@/server/services/preparation.service";

type StationSlug = "kitchen" | "bar" | "waiter";
type View = "board" | "history" | "products";

interface Board {
  station: PreparationStation;
  tickets: BoardTicket[];
}
interface HistoryEntry {
  orderId: string;
  orderNumber: number;
  tableNumber: number;
  acceptedAt: string | null;
  readyAt: string;
  deliveredAt: string | null;
  items: { productName: string; quantity: number }[];
}
interface StationProduct {
  id: string;
  name: string;
  available: boolean;
  category: { name: string };
}

const COLUMNS: { id: BoardColumn; title: string; empty: string }[] = [
  { id: "NEW", title: "Nove narudžbe", empty: "Nema novih narudžbi." },
  { id: "IN_PROGRESS", title: "U pripremi", empty: "Ništa trenutno nije u pripremi." },
  { id: "READY", title: "Spremno", empty: "Spremne narudžbe čekaju konobara ovdje." },
];

const RAIL = "#121614";

/**
 * Shared kitchen / bar board. High-contrast, large touch targets, oldest tickets first.
 * Each item can be advanced on its own (tap), or the whole ticket at once.
 */
export function PreparationBoard({ station }: { station: StationSlug }) {
  const [view, setView] = useState<View>("board");
  const boardKey = ["station", station, "board"];
  const board = useLiveQuery<Board>(boardKey, `/api/staff/preparation/${station}`);
  const now = useNow(15_000);

  const counts = useMemo(() => {
    const c: Record<BoardColumn, number> = { NEW: 0, IN_PROGRESS: 0, READY: 0 };
    for (const t of board.data?.tickets ?? []) c[t.column] += 1;
    return c;
  }, [board.data]);

  return (
    <div
      className="flex min-h-[calc(100dvh-3.5rem)] flex-col bg-[#121614] text-white"
      style={{ "--ticket-rail": RAIL } as CSSProperties}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2 sm:px-5">
        <nav aria-label="Prikaz" className="flex gap-1 rounded-xl bg-white/5 p-1">
          {(
            [
              ["board", "Tabla", LayoutGrid],
              ["history", "Historija", History],
              ["products", "Dostupnost", PackageX],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              aria-pressed={view === id}
              className={cn(
                "flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
                view === id ? "bg-white text-[#121614]" : "text-white/70 hover:text-white",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm text-white/70">
          {board.isError ? (
            <span className="flex items-center gap-1.5 font-medium text-red-300" role="alert">
              <WifiOff className="size-4" aria-hidden />
              Nema veze
            </span>
          ) : null}
          <span className="num hidden sm:inline">
            {counts.NEW} novih, {counts.IN_PROGRESS} u pripremi
          </span>
          <time className="num text-2xl font-semibold text-white" suppressHydrationWarning>
            {formatTime(now)}
          </time>
        </div>
      </div>

      {view === "board" ? (
        <BoardView board={board.data} loading={board.isPending} station={station} boardKey={boardKey} now={now} />
      ) : view === "history" ? (
        <HistoryView station={station} />
      ) : (
        <ProductsView station={station} />
      )}
    </div>
  );
}

function BoardView({
  board,
  loading,
  station,
  boardKey,
  now,
}: {
  board: Board | undefined;
  loading: boolean;
  station: StationSlug;
  boardKey: string[];
  now: Date;
}) {
  const qc = useQueryClient();

  // Optimistic item updates: the cook sees the change instantly; the next poll confirms it.
  const itemMutation = useMutation({
    mutationFn: ({ itemId, status }: { itemId: string; status: "IN_PROGRESS" | "READY" }) =>
      api(`/api/staff/order-items/${itemId}/status`, { method: "POST", body: { status } }),
    onMutate: async ({ itemId, status }) => {
      await qc.cancelQueries({ queryKey: boardKey });
      const previous = qc.getQueryData<Board>(boardKey);
      qc.setQueryData<Board>(boardKey, (b) =>
        b
          ? {
              ...b,
              tickets: b.tickets.map((t) => ({
                ...t,
                items: t.items.map((i) => (i.id === itemId ? { ...i, status } : i)),
              })),
            }
          : b,
      );
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) qc.setQueryData(boardKey, context.previous);
      toast.error(errorMessage(error));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: boardKey }),
  });

  const ticketMutation = useMutation({
    mutationFn: ({ orderId, action }: { orderId: string; action: "START" | "READY" }) =>
      api(`/api/staff/orders/${orderId}/station`, {
        method: "POST",
        body: { station: station.toUpperCase(), action },
      }),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => qc.invalidateQueries({ queryKey: boardKey }),
  });

  if (!board) {
    return (
      <div className="grid flex-1 place-items-center text-white/60">
        {loading ? <Loader2 className="size-8 animate-spin" aria-label="Učitavam" /> : "Tabla se nije učitala."}
      </div>
    );
  }

  return (
    <div className="flex flex-1 snap-x snap-mandatory scroll-px-3 scrollbar-none gap-4 overflow-x-auto p-3 sm:scroll-px-5 sm:p-5 lg:grid lg:snap-none lg:grid-cols-3 lg:overflow-visible">
      {COLUMNS.map((col) => {
        const tickets = board.tickets.filter((t) => t.column === col.id);
        return (
          <section
            key={col.id}
            aria-labelledby={`col-${col.id}`}
            className="flex w-[86vw] max-w-md shrink-0 snap-start flex-col gap-4 sm:w-[420px] lg:w-auto lg:max-w-none"
          >
            <h2 id={`col-${col.id}`} className="flex items-center gap-2 text-lg font-semibold">
              {col.id === "NEW" ? (
                <Circle className="size-5 text-orange-300" aria-hidden />
              ) : col.id === "IN_PROGRESS" ? (
                <CircleDot className="size-5 text-violet-300" aria-hidden />
              ) : (
                <CheckCheck className="size-5 text-teal-300" aria-hidden />
              )}
              {col.title}
              <span className="num ml-auto rounded-full bg-white/10 px-2.5 py-0.5 text-sm">{tickets.length}</span>
            </h2>
            {tickets.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/15 px-4 py-8 text-center text-sm text-white/50">
                {col.empty}
              </p>
            ) : (
              <ul className="space-y-5 pt-1.5">
                {tickets.map((t) => (
                  <Ticket
                    key={t.orderId}
                    ticket={t}
                    now={now}
                    busy={ticketMutation.isPending && ticketMutation.variables?.orderId === t.orderId}
                    onItem={(itemId, status) => itemMutation.mutate({ itemId, status })}
                    onTicket={(action) => ticketMutation.mutate({ orderId: t.orderId, action })}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Ticket({
  ticket: t,
  now,
  busy,
  onItem,
  onTicket,
}: {
  ticket: BoardTicket;
  now: Date;
  busy: boolean;
  onItem: (itemId: string, status: "IN_PROGRESS" | "READY") => void;
  onTicket: (action: "START" | "READY") => void;
}) {
  const level = t.column === "READY" ? 0 : urgency(t.acceptedAt, now);
  const ready = t.column === "READY";
  return (
    <li className={cn("ticket", ready && "opacity-90")}>
      {/* Waiting time escalates: amber from 10 min, red from 20 min (colour + flame icon + minutes). */}
      <div
        className={cn(
          "flex items-start justify-between gap-3 px-4 pt-4 pb-3",
          level === 2 && "bg-red-100",
          level === 1 && "bg-amber-100",
        )}
      >
        <div>
          <p className="num text-2xl leading-none font-bold">Sto {t.tableNumber}</p>
          <p className="num mt-1 text-sm text-[#5d6661]">
            #{t.orderNumber}, primljeno u {formatTime(t.acceptedAt)}
          </p>
        </div>
        <span
          className={cn(
            "num inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold",
            level === 2
              ? "bg-red-600 text-white"
              : level === 1
                ? "bg-amber-400 text-[#1b201e]"
                : "bg-[#eef0ec] text-[#1b201e]",
          )}
          title="Vrijeme od prihvatanja"
        >
          {level === 2 ? <Flame className="size-4" aria-hidden /> : null}
          {minutesSince(t.acceptedAt, now) < 1 ? "upravo" : formatElapsed(t.acceptedAt, now)}
        </span>
      </div>

      <ul className="divide-y divide-dashed divide-[#d9ddd6] border-y border-dashed border-[#d9ddd6]">
        {t.items.map((i) => {
          const next = i.status === "QUEUED" ? "IN_PROGRESS" : i.status === "IN_PROGRESS" ? "READY" : null;
          return (
            <li key={i.id}>
              <button
                type="button"
                disabled={!next}
                onClick={() => next && onItem(i.id, next)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left disabled:cursor-default"
                aria-label={`${i.quantity}× ${i.productName}: ${next === "IN_PROGRESS" ? "počni pripremu" : next === "READY" ? "označi spremno" : "spremno"}`}
              >
                <ItemStatusIcon status={i.status} />
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "text-lg leading-snug font-semibold",
                      i.status === "READY" && "text-[#5d6661] line-through decoration-2",
                    )}
                  >
                    <span className="num">{i.quantity}×</span> {i.productName}
                  </p>
                  {i.note ? (
                    <p className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-amber-200 px-2 py-0.5 text-sm font-semibold text-[#78350f]">
                      <MessageSquareText className="size-3.5" aria-hidden />
                      {i.note}
                    </p>
                  ) : null}
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {t.orderNote ? (
        <p className="mx-4 mt-3 rounded-md bg-amber-100 px-3 py-2 text-sm text-[#78350f]">
          <strong>Napomena:</strong> {t.orderNote}
        </p>
      ) : null}
      {t.otherStations.length > 0 ? (
        <p className="mx-4 mt-3 flex items-center gap-1.5 text-sm text-[#5d6661]">
          <ClipboardList className="size-4" aria-hidden />
          {t.otherStations.map((o) => `${STATION_LABEL[o.station]}: ${o.ready}/${o.total} spremno`).join(", ")}
        </p>
      ) : null}

      <div className="p-4 pt-3">
        {t.column === "NEW" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onTicket("START")}
            className="h-14 w-full rounded-xl bg-[#1b201e] text-base font-semibold text-white transition-colors hover:bg-black disabled:opacity-60"
          >
            Počni pripremu
          </button>
        ) : t.column === "IN_PROGRESS" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onTicket("READY")}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#047857] text-base font-semibold text-white transition-colors hover:bg-[#065f46] disabled:opacity-60"
          >
            <CheckCheck className="size-5" aria-hidden />
            Sve spremno
          </button>
        ) : (
          <p className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#e6f4f1] text-sm font-semibold text-[#0f766e]">
            <Check className="size-4" aria-hidden />
            Čeka konobara
          </p>
        )}
      </div>
    </li>
  );
}

function ItemStatusIcon({ status }: { status: "QUEUED" | "IN_PROGRESS" | "READY" }) {
  if (status === "READY")
    return (
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-[#0f766e] text-white">
        <Check className="size-4" aria-hidden />
      </span>
    );
  if (status === "IN_PROGRESS")
    return (
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border-2 border-[#7c3aed] text-[#7c3aed]">
        <CircleDot className="size-4" aria-hidden />
      </span>
    );
  return <span className="mt-0.5 size-7 shrink-0 rounded-full border-2 border-[#c3c9c4]" aria-hidden />;
}

function HistoryView({ station }: { station: StationSlug }) {
  const history = useQuery({
    queryKey: ["station", station, "history"],
    queryFn: () => api<{ history: HistoryEntry[] }>(`/api/staff/preparation/${station}?view=history`),
    refetchInterval: 30_000,
  });
  const list = history.data?.history ?? [];
  return (
    <div className="mx-auto w-full max-w-3xl p-3 sm:p-5">
      <h2 className="mb-3 text-lg font-semibold">Završeno u posljednjih 12 sati</h2>
      {history.isPending ? (
        <Loader2 className="mx-auto mt-10 size-8 animate-spin text-white/60" aria-label="Učitavam" />
      ) : list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/15 px-4 py-8 text-center text-sm text-white/50">
          Još nema završenih narudžbi danas.
        </p>
      ) : (
        <ul className="divide-y divide-white/10 rounded-xl border border-white/10">
          {list.map((h) => {
            const prep = h.acceptedAt
              ? Math.max(0, Math.round((Date.parse(h.readyAt) - Date.parse(h.acceptedAt)) / 60_000))
              : null;
            return (
              <li key={h.orderId} className="flex items-start gap-4 px-4 py-3">
                <div className="num w-20 shrink-0">
                  <p className="font-semibold">Sto {h.tableNumber}</p>
                  <p className="text-xs text-white/50">#{h.orderNumber}</p>
                </div>
                <p className="min-w-0 flex-1 text-sm text-white/80">
                  {h.items.map((i) => `${i.quantity}× ${i.productName}`).join(", ")}
                </p>
                <div className="num shrink-0 text-right text-sm">
                  <p>{formatTime(h.readyAt)}</p>
                  {prep !== null ? <p className="text-xs text-white/50">{prep} min priprema</p> : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ProductsView({ station }: { station: StationSlug }) {
  const qc = useQueryClient();
  const key = ["station", station, "products"];
  const products = useQuery({
    queryKey: key,
    queryFn: () => api<{ products: StationProduct[] }>(`/api/staff/preparation/${station}?view=products`),
  });
  const toggle = useMutation({
    mutationFn: ({ id, available }: { id: string; available: boolean }) =>
      api(`/api/staff/products/${id}/availability`, { method: "POST", body: { available } }),
    onMutate: async ({ id, available }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<{ products: StationProduct[] }>(key);
      qc.setQueryData<{ products: StationProduct[] }>(key, (d) =>
        d ? { products: d.products.map((p) => (p.id === id ? { ...p, available } : p)) } : d,
      );
      return { previous };
    },
    onSuccess: (_d, v) => {
      const name = products.data?.products.find((p) => p.id === v.id)?.name ?? "Proizvod";
      toast.success(v.available ? `${name} je ponovo dostupan` : `${name} je označen kao nedostupan`);
    },
    onError: (error, _v, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
      toast.error(errorMessage(error));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  const grouped = useMemo(() => {
    const m = new Map<string, StationProduct[]>();
    for (const p of products.data?.products ?? []) {
      const list = m.get(p.category.name) ?? [];
      list.push(p);
      m.set(p.category.name, list);
    }
    return [...m.entries()];
  }, [products.data]);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-3 sm:p-5">
      <p className="text-sm text-white/70">
        Nedostupni proizvodi su odmah sakriveni iz narudžbe gostima i konobaru. Uključite ih ponovo kada stignu.
      </p>
      {products.isPending ? (
        <Loader2 className="mx-auto mt-10 size-8 animate-spin text-white/60" aria-label="Učitavam" />
      ) : (
        grouped.map(([category, list]) => (
          <section key={category} className="space-y-2">
            <h2 className="font-semibold text-white/80">{category}</h2>
            <ul className="divide-y divide-white/10 rounded-xl border border-white/10">
              {list.map((p) => (
                <li key={p.id}>
                  <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4">
                    <span className={cn("font-medium", !p.available && "text-white/50 line-through")}>{p.name}</span>
                    <span className="flex items-center gap-3 text-sm">
                      <span className={p.available ? "text-teal-300" : "text-red-300"}>
                        {p.available ? "Dostupno" : "Nedostupno"}
                      </span>
                      <Switch
                        checked={p.available}
                        onCheckedChange={(available) => toggle.mutate({ id: p.id, available })}
                        aria-label={`${p.name} dostupno`}
                      />
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
