"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ClipboardList, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DateField } from "@/components/shared/date-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/shared/feedback";
import { OrderStatusPill } from "@/components/shared/status";
import { api } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { BILL_STATUS_LABEL, ORDER_STATUS_SHORT, STATION_LABEL } from "@/lib/labels";
import { formatDateTime, formatTime } from "@/lib/time";
import type { Jsonify } from "@/lib/jsonify";
import type { BillStatus, OrderStatus, PreparationStation } from "@/generated/prisma/enums";
import type { getOrderDetail, listOrders } from "@/server/services/order-query.service";

type OrderList = Jsonify<Awaited<ReturnType<typeof listOrders>>>;
type OrderDetail = Jsonify<Awaited<ReturnType<typeof getOrderDetail>>>;

const STATUSES = [
  "ALL",
  "PENDING",
  "ACCEPTED",
  "IN_PREPARATION",
  "READY",
  "DELIVERED",
  "REJECTED",
  "CANCELLED",
] as const;
const ACTOR_LABEL: Record<string, string> = { CUSTOMER: "Gost", STAFF: "Osoblje", SYSTEM: "Sistem" };

export function OrdersView() {
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("ALL");
  const [table, setTable] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);

  const params = new URLSearchParams({ status, page: String(page), pageSize: "20" });
  if (/^\d+$/.test(table)) params.set("table", table);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const list = useQuery({
    queryKey: ["manager", "orders", params.toString()],
    queryFn: () => api<OrderList>(`/api/manager/orders?${params}`),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });

  const resetPage =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      fn(v);
      setPage(1);
    };
  const d = list.data;

  return (
    <>
      <PageHeader title="Narudžbe" description="Sve narudžbe objekta, najnovije prve." />

      <div className="flex flex-wrap items-end gap-3" role="search" aria-label="Filteri narudžbi">
        <div className="space-y-1.5">
          <Label htmlFor="f-from">Od</Label>
          <DateField id="f-from" value={from} onChange={resetPage(setFrom)} max={to || undefined} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-to">Do</Label>
          <DateField id="f-to" value={to} onChange={resetPage(setTo)} min={from || undefined} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-status">Status</Label>
          <Select value={status} onValueChange={(v) => resetPage(setStatus)(v as (typeof STATUSES)[number])}>
            <SelectTrigger id="f-status" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s === "ALL" ? "Svi statusi" : ORDER_STATUS_SHORT[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-table">Sto</Label>
          <Input
            id="f-table"
            inputMode="numeric"
            placeholder="npr. 5"
            value={table}
            onChange={(e) => resetPage(setTable)(e.target.value.replace(/\D/g, ""))}
            className="w-24"
          />
        </div>
        {status !== "ALL" || table || from || to ? (
          <Button
            variant="ghost"
            onClick={() => {
              setStatus("ALL");
              setTable("");
              setFrom("");
              setTo("");
              setPage(1);
            }}
          >
            Poništi filtere
          </Button>
        ) : null}
      </div>

      <div className="rounded-xl border bg-card">
        {!d ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
        ) : d.rows.length === 0 ? (
          <EmptyState icon={ClipboardList} title="Nema narudžbi za odabrane filtere" />
        ) : (
          <div className={list.isFetching ? "opacity-70 transition-opacity" : undefined}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Broj</TableHead>
                  <TableHead>Vrijeme</TableHead>
                  <TableHead>Sto</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden md:table-cell">Račun</TableHead>
                  <TableHead className="text-right">Stavki</TableHead>
                  <TableHead className="text-right">Iznos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.rows.map((o) => (
                  <TableRow key={o.id} className="cursor-pointer" onClick={() => setSelected(o.id)}>
                    <TableCell className="num font-semibold">
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5"
                        onClick={() => setSelected(o.id)}
                      >
                        #{o.orderNumber}
                        {o.source === "STAFF" ? (
                          <UserRound className="size-3.5 text-muted-foreground" aria-label="Unio konobar" />
                        ) : null}
                      </button>
                    </TableCell>
                    <TableCell className="num text-muted-foreground">{formatDateTime(o.createdAt)}</TableCell>
                    <TableCell className="num">{o.tableNumber}</TableCell>
                    <TableCell>
                      <OrderStatusPill status={o.status as OrderStatus} />
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {o.billStatus ? BILL_STATUS_LABEL[o.billStatus as BillStatus] : ""}
                    </TableCell>
                    <TableCell className="num text-right">{o.itemCount}</TableCell>
                    <TableCell className="num text-right font-medium">{formatMoney(o.totalMinor)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between border-t px-4 py-3 text-sm">
              <span className="num text-muted-foreground">
                {d.total} narudžbi, stranica {d.page} od {d.pages}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft />
                  Prethodna
                </Button>
                <Button variant="outline" size="sm" disabled={page >= d.pages} onClick={() => setPage((p) => p + 1)}>
                  Sljedeća
                  <ChevronRight />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      <Sheet open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {selected ? <OrderDetailView id={selected} /> : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

function OrderDetailView({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ["manager", "order", id],
    queryFn: () => api<OrderDetail>(`/api/manager/orders/${id}`),
  });
  const o = q.data;
  if (!o) {
    return (
      <div className="space-y-3 p-6">
        <SheetTitle className="sr-only">Učitavam narudžbu</SheetTitle>
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle className="num text-xl">Narudžba #{o.orderNumber}</SheetTitle>
        <SheetDescription className="num">
          Sto {o.tableSession.table.number}, {formatDateTime(o.createdAt)},{" "}
          {o.source === "STAFF" ? "unio konobar" : "QR narudžba"}
        </SheetDescription>
        <div className="pt-1">
          <OrderStatusPill status={o.status as OrderStatus} />
        </div>
      </SheetHeader>
      <div className="space-y-6 p-4">
        <section>
          <h3 className="mb-2 text-sm font-semibold">Stavke</h3>
          <ul className="divide-y rounded-lg border text-sm">
            {o.items.map((i) => (
              <li key={i.id} className="flex items-start justify-between gap-3 px-3 py-2">
                <div>
                  <p>
                    <span className="num font-semibold">{i.quantity}×</span> {i.productName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {STATION_LABEL[i.station as PreparationStation]}, {formatMoney(i.unitPriceMinor)} po komadu
                    {i.note ? `, napomena: ${i.note}` : ""}
                  </p>
                </div>
                <span className="num">{formatMoney(i.lineTotalMinor)}</span>
              </li>
            ))}
            <li className="flex justify-between px-3 py-2 font-semibold">
              <span>Ukupno</span>
              <span className="num">{formatMoney(o.totalMinor)}</span>
            </li>
          </ul>
          {o.note ? <p className="mt-2 text-sm text-muted-foreground">Napomena: {o.note}</p> : null}
        </section>
        <section>
          <h3 className="mb-2 text-sm font-semibold">Historija statusa</h3>
          <ol className="space-y-3 border-l pl-4">
            {o.statusHistory.map((h) => (
              <li key={h.id} className="relative text-sm">
                <span
                  className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-background bg-primary"
                  aria-hidden
                />
                <p className="font-medium">
                  {h.fromStatus ? `${ORDER_STATUS_SHORT[h.fromStatus as OrderStatus]} → ` : ""}
                  {ORDER_STATUS_SHORT[h.toStatus as OrderStatus]}
                </p>
                <p className="num text-xs text-muted-foreground">
                  {formatTime(h.createdAt)}, {ACTOR_LABEL[h.actorType] ?? h.actorType}
                  {h.reason ? `, ${h.reason}` : ""}
                </p>
              </li>
            ))}
          </ol>
        </section>
        {o.tableSession.bill ? (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm">
            Račun stola: {BILL_STATUS_LABEL[o.tableSession.bill.status as BillStatus].toLowerCase()}
            {o.tableSession.bill.status === "PAID" ? `, ${formatMoney(o.tableSession.bill.totalMinor)}` : ""}
          </p>
        ) : null}
      </div>
    </>
  );
}
