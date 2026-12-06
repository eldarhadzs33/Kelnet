"use client";

import { useState } from "react";
import {
  BellRing,
  Check,
  CircleSlash,
  DoorOpen,
  History,
  KeyRound,
  MoreHorizontal,
  Plus,
  Receipt,
  Smartphone,
  UserRound,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { OrderStatusPill } from "@/components/shared/status";
import { Elapsed } from "@/components/shared/elapsed";
import { Confirm } from "@/components/shared/confirm";
import { useLiveQuery } from "@/lib/live/use-live-query";
import { formatMoney } from "@/lib/money";
import { ITEM_STATUS_LABEL, PAYMENT_METHOD_LABEL, SERVICE_REASON_LABEL, STATION_LABEL } from "@/lib/labels";
import { formatDateTime, formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type {
  OrderItemStatus,
  OrderStatus,
  PaymentMethod,
  PreparationStation,
  ServiceRequestReason,
} from "@/generated/prisma/enums";
import { useStaffAction } from "@/components/staff/use-staff-action";
import { ManualOrderDialog } from "./manual-order-dialog";
import { PaymentDialog, ReasonDialog } from "./dialogs";
import { WAITER_KEYS, type TableDetail, type TableOrder } from "./types";

const OPEN_STATUSES: string[] = ["PENDING", "ACCEPTED", "IN_PREPARATION", "READY"];
const REJECT_REASONS = ["Proizvod nije dostupan", "Kuhinja je zatvorena", "Pogrešan sto", "Duplikat narudžbe"];
const CANCEL_REASONS = ["Gost je odustao", "Proizvod je nestao", "Pogrešno uneseno"];

const ITEM_TONE: Partial<Record<OrderItemStatus, string>> = {
  QUEUED: "var(--status-occupied)",
  IN_PROGRESS: "var(--status-prep)",
  READY: "var(--status-ready)",
  DELIVERED: "var(--status-free)",
};

export function TableSheet({ tableId, onClose }: { tableId: string | null; onClose: () => void }) {
  return (
    <Sheet open={tableId !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl">
        {tableId ? <TableDetailView key={tableId} tableId={tableId} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function TableDetailView({ tableId }: { tableId: string }) {
  const detail = useLiveQuery<TableDetail>(WAITER_KEYS.table(tableId), `/api/staff/tables/${tableId}`);
  const action = useStaffAction([["waiter"]]);
  const [manualOpen, setManualOpen] = useState(false);
  const d = detail.data;

  if (!d) {
    return (
      <div className="space-y-4 p-6" aria-busy>
        <SheetTitle className="sr-only">Učitavam sto</SheetTitle>
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-24" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  const s = d.session;
  return (
    <>
      <SheetHeader className="border-b p-5 pr-12">
        <div className="flex items-center gap-3">
          <SheetTitle className="num text-2xl font-semibold">Sto {d.table.number}</SheetTitle>
          {s ? (
            <span className="rounded-full bg-[color-mix(in_oklab,var(--status-occupied)_12%,transparent)] px-2.5 py-0.5 text-xs font-semibold text-[var(--status-occupied)]">
              Zauzet
            </span>
          ) : (
            <span className="rounded-full bg-[color-mix(in_oklab,var(--status-free)_12%,transparent)] px-2.5 py-0.5 text-xs font-semibold text-[var(--status-free)]">
              Slobodan
            </span>
          )}
        </div>
        <SheetDescription>
          {d.table.name === `Sto ${d.table.number}` ? "" : `${d.table.name}, `}
          {d.table.capacity} mjesta
          {s ? `, otvoren u ${formatTime(s.openedAt)}` : ""}
        </SheetDescription>
        {s ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="size-4" aria-hidden />
              {s.devices} {s.devices === 1 ? "uređaj" : "uređaja"} za stolom
            </span>
            {s.pin ? (
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="size-4" aria-hidden />
                PIN <strong className="num text-foreground">{s.pin}</strong>
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() =>
                    action.mutate({ url: `/api/staff/table-sessions/${s.id}/pin`, success: "Novi PIN je izdat" })
                  }
                >
                  Novi PIN
                </Button>
              </span>
            ) : null}
          </div>
        ) : null}
      </SheetHeader>

      <div className="space-y-6 p-5">
        {!s ? (
          <div className="space-y-3 rounded-xl border border-dashed p-5 text-center">
            <p className="font-medium">Sto je slobodan</p>
            <p className="text-sm text-muted-foreground">
              Gosti otvaraju sto skeniranjem QR koda. Za goste bez telefona unesite narudžbu ručno.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setManualOpen(true)}>
                <Plus />
                Nova narudžba
              </Button>
              <Button
                variant="outline"
                disabled={action.isPending}
                onClick={() =>
                  action.mutate({
                    url: `/api/staff/tables/${tableId}/open`,
                    success: `Sto ${d.table.number} je otvoren`,
                  })
                }
              >
                <DoorOpen />
                Otvori sto
              </Button>
            </div>
          </div>
        ) : (
          <>
            <Requests session={s} />
            <section className="space-y-3" aria-labelledby="orders-h">
              <div className="flex items-center justify-between">
                <h3 id="orders-h" className="font-semibold">
                  Narudžbe <span className="num text-muted-foreground">({s.orders.length})</span>
                </h3>
                <Button size="sm" variant="outline" onClick={() => setManualOpen(true)}>
                  <Plus />
                  Nova narudžba
                </Button>
              </div>
              {s.orders.length === 0 ? (
                <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                  Gosti još nisu naručili.
                </p>
              ) : (
                <ul className="space-y-3">
                  {s.orders.map((o) => (
                    <OrderCard key={o.id} order={o} />
                  ))}
                </ul>
              )}
            </section>
            <BillPanel detail={d} />
          </>
        )}

        {d.history.length > 0 ? (
          <section className="space-y-2" aria-labelledby="history-h">
            <h3 id="history-h" className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <History className="size-4" aria-hidden />
              Prethodne posjete
            </h3>
            <ul className="divide-y rounded-xl border text-sm">
              {d.history.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="num text-muted-foreground">
                    {formatDateTime(h.openedAt)}
                    {h.closedAt ? `–${formatTime(h.closedAt)}` : ""}
                  </span>
                  <span className="num">
                    {h.orderCount} nar., {formatMoney(h.totalMinor)}
                    {h.paymentMethod ? `, ${PAYMENT_METHOD_LABEL[h.paymentMethod as PaymentMethod].toLowerCase()}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <ManualOrderDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        tableId={tableId}
        tableNumber={d.table.number}
      />
    </>
  );
}

function Requests({ session }: { session: NonNullable<TableDetail["session"]> }) {
  const action = useStaffAction([["waiter"]]);
  if (session.requests.length === 0) return null;
  return (
    <section aria-label="Otvoreni zahtjevi" className="space-y-2">
      {session.requests.map((r) => {
        const bill = r.type === "BILL";
        const color = bill ? "var(--status-bill)" : "var(--status-occupied)";
        return (
          <div
            key={r.id}
            className="flex items-center gap-3 rounded-xl border p-3"
            style={{
              borderColor: `color-mix(in oklab, ${color} 40%, transparent)`,
              backgroundColor: `color-mix(in oklab, ${color} 6%, transparent)`,
            }}
          >
            {bill ? (
              <Receipt className="size-5 shrink-0" style={{ color }} aria-hidden />
            ) : (
              <BellRing className="size-5 shrink-0" style={{ color }} aria-hidden />
            )}
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">
                {bill
                  ? `Traži račun, ${PAYMENT_METHOD_LABEL[(r.paymentMethod ?? "CASH") as PaymentMethod].toLowerCase()}`
                  : `Poziv: ${r.reason ? SERVICE_REASON_LABEL[r.reason as ServiceRequestReason].toLowerCase() : "pomoć"}`}
              </p>
              <p className="text-muted-foreground">
                {r.note ? `${r.note}, ` : ""}
                <Elapsed since={r.createdAt} />
              </p>
            </div>
            {!bill ? (
              <Button
                size="sm"
                variant="outline"
                disabled={action.isPending}
                onClick={() =>
                  action.mutate({ url: `/api/staff/service-requests/${r.id}/resolve`, success: "Poziv riješen" })
                }
              >
                <Check />
                Riješeno
              </Button>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

function OrderCard({ order: o }: { order: TableOrder }) {
  const action = useStaffAction([["waiter"]]);
  const [reasonFor, setReasonFor] = useState<"reject" | "cancel" | null>(null);
  const status = o.status as OrderStatus;
  const waiterItemsOpen = o.items.some(
    (i) => i.station === "WAITER" && (i.status === "QUEUED" || i.status === "IN_PROGRESS"),
  );
  const canCancel = ["ACCEPTED", "IN_PREPARATION", "READY"].includes(status);
  const url = (a: string) => `/api/staff/orders/${o.id}/${a}`;

  return (
    <li
      className={cn(
        "rounded-xl border bg-card",
        status === "PENDING" && "border-[color-mix(in_oklab,var(--status-new)_50%,transparent)]",
        status === "READY" && "border-[color-mix(in_oklab,var(--status-ready)_50%,transparent)]",
        !OPEN_STATUSES.includes(status) && "opacity-75",
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="num font-semibold">#{o.orderNumber}</span>
          <span className="num text-xs text-muted-foreground">
            {formatTime(o.createdAt)}, <Elapsed since={o.createdAt} />
          </span>
          {o.source === "STAFF" ? (
            <UserRound className="size-3.5 text-muted-foreground" aria-label="Unio konobar" />
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          <OrderStatusPill status={status} />
          {canCancel ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label="Više radnji">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem variant="destructive" onSelect={() => setReasonFor("cancel")}>
                  <CircleSlash />
                  Otkaži narudžbu
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      <ul className="space-y-1.5 px-3 py-2.5 text-sm">
        {o.items.map((i) => {
          const tone = ITEM_TONE[i.status as OrderItemStatus];
          return (
            <li key={i.id} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p>
                  <span className="num font-semibold">{i.quantity}×</span> {i.productName}
                </p>
                {i.note ? <p className="text-xs text-muted-foreground italic">{i.note}</p> : null}
              </div>
              <div className="flex shrink-0 flex-col items-end text-xs">
                <span className="num text-sm">{formatMoney(i.lineTotalMinor)}</span>
                {["ACCEPTED", "IN_PREPARATION", "READY"].includes(status) ? (
                  <span style={tone ? { color: tone } : undefined} className={cn(!tone && "text-muted-foreground")}>
                    {STATION_LABEL[i.station as PreparationStation]}:{" "}
                    {ITEM_STATUS_LABEL[i.status as OrderItemStatus].toLowerCase()}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {o.note ? <p className="px-3 pb-2 text-sm text-muted-foreground">Napomena: {o.note}</p> : null}
      {o.rejectionReason || o.cancellationReason ? (
        <p className="mx-3 mb-2 flex items-center gap-1.5 rounded-md bg-destructive/10 px-2 py-1 text-xs text-destructive">
          <XCircle className="size-3.5" aria-hidden />
          {o.rejectionReason ?? o.cancellationReason}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2">
        <span className="num text-sm font-semibold">{formatMoney(o.totalMinor)}</span>
        <div className="flex flex-wrap gap-2">
          {status === "PENDING" ? (
            <>
              <Button size="sm" variant="outline" onClick={() => setReasonFor("reject")}>
                Odbij
              </Button>
              <Button
                size="sm"
                disabled={action.isPending}
                onClick={() => action.mutate({ url: url("accept"), success: `Narudžba #${o.orderNumber} prihvaćena` })}
              >
                <Check />
                Prihvati
              </Button>
            </>
          ) : null}
          {waiterItemsOpen ? (
            <Button
              size="sm"
              variant="outline"
              disabled={action.isPending}
              onClick={() =>
                action.mutate({
                  url: url("station"),
                  body: { station: "WAITER", action: "READY" },
                  success: "Stavke konobara su spremne",
                })
              }
            >
              Moje stavke spremne
            </Button>
          ) : null}
          {status === "READY" ? (
            <Button
              size="sm"
              disabled={action.isPending}
              onClick={() => action.mutate({ url: url("deliver"), success: `Narudžba #${o.orderNumber} dostavljena` })}
            >
              <Check />
              Dostavljeno
            </Button>
          ) : null}
        </div>
      </div>

      <ReasonDialog
        open={reasonFor !== null}
        onOpenChange={(open) => !open && setReasonFor(null)}
        title={reasonFor === "reject" ? `Odbij narudžbu #${o.orderNumber}` : `Otkaži narudžbu #${o.orderNumber}`}
        description={
          reasonFor === "reject"
            ? "Narudžba neće ići na pripremu i neće biti na računu."
            : "Otkazana narudžba se uklanja s računa i iz pripreme."
        }
        confirmLabel={reasonFor === "reject" ? "Odbij narudžbu" : "Otkaži narudžbu"}
        suggestions={reasonFor === "reject" ? REJECT_REASONS : CANCEL_REASONS}
        pending={action.isPending}
        onConfirm={(reason) =>
          action.mutate(
            {
              url: url(reasonFor === "reject" ? "reject" : "cancel"),
              body: { reason },
              success: reasonFor === "reject" ? "Narudžba odbijena" : "Narudžba otkazana",
            },
            { onSuccess: () => setReasonFor(null) },
          )
        }
      />
    </li>
  );
}

function BillPanel({ detail }: { detail: TableDetail }) {
  const s = detail.session!;
  const action = useStaffAction([["waiter"]]);
  const [paying, setPaying] = useState(false);
  const bill = s.bill;
  if (!bill) return null;

  const pending = s.orders.some((o) => o.status === "PENDING");
  const undelivered = s.orders.some((o) => ["ACCEPTED", "IN_PREPARATION", "READY"].includes(o.status));
  const total = bill.totalMinor;
  const requested = bill.status === "PAYMENT_REQUESTED";
  const blocker = pending
    ? "Prvo prihvatite ili odbijte narudžbe koje čekaju."
    : undelivered
      ? "Sve narudžbe moraju biti dostavljene prije naplate."
      : null;

  return (
    <section
      aria-labelledby="bill-h"
      className={cn(
        "space-y-3 rounded-xl border p-4",
        requested && "border-[color-mix(in_oklab,var(--status-bill)_45%,transparent)]",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="bill-h" className="font-semibold">
            Račun
          </h3>
          <p className="text-sm text-muted-foreground">
            {requested
              ? `Gost traži račun, ${PAYMENT_METHOD_LABEL[(bill.requestedPaymentMethod ?? "CASH") as PaymentMethod].toLowerCase()}`
              : "Otvoren"}
          </p>
        </div>
        <p className="num text-2xl font-semibold tracking-tight">{formatMoney(total)}</p>
      </div>
      {total > 0 ? (
        <>
          {blocker ? <p className="text-sm text-amber-ink">{blocker}</p> : null}
          <Button
            className="w-full"
            size="lg"
            disabled={Boolean(blocker) || action.isPending}
            onClick={() => setPaying(true)}
          >
            <Receipt />
            Potvrdi plaćanje
          </Button>
          <PaymentDialog
            // Remount when the guest picks a method so the dialog preselects it (state is seeded once).
            key={`${bill.id}:${bill.requestedPaymentMethod ?? ""}`}
            open={paying}
            onOpenChange={setPaying}
            tableNumber={detail.table.number}
            totalMinor={total}
            requestedMethod={(bill.requestedPaymentMethod as "CASH" | "CARD" | null) ?? null}
            pending={action.isPending}
            onConfirm={(method) =>
              action.mutate(
                {
                  url: `/api/staff/bills/${bill.id}/confirm`,
                  body: { method, expectedTotalMinor: total },
                  success: `Sto ${detail.table.number} je naplaćen i oslobođen`,
                },
                { onSuccess: () => setPaying(false) },
              )
            }
          />
        </>
      ) : !pending ? (
        <Confirm
          trigger={
            <Button variant="outline" className="w-full" disabled={action.isPending}>
              <DoorOpen />
              Zatvori praznu posjetu
            </Button>
          }
          title={`Zatvoriti sto ${detail.table.number}?`}
          description="Posjeta nema ništa za naplatu. Sto se oslobađa, a uređaji gostiju se odjavljuju."
          confirmLabel="Zatvori posjetu"
          onConfirm={() =>
            action.mutate({
              url: `/api/staff/table-sessions/${s.id}/close`,
              success: `Sto ${detail.table.number} je oslobođen`,
            })
          }
        />
      ) : null}
    </section>
  );
}
