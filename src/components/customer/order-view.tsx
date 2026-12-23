"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CircleCheckBig, Plus, QrCode, ReceiptText, TimerOff, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/feedback";
import { OrderStatusPill } from "@/components/shared/status";
import { Confirm } from "@/components/shared/confirm";
import { errorMessage } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { ITEM_STATUS_LABEL, ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { OrderItemStatus, OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import { useCart } from "@/stores/cart.store";
import { useCustomerMutation, useCustomerState, type CustomerStateData } from "@/features/customer/hooks";
import { useRestaurant } from "./restaurant-context";
import { CustomerTopBar } from "./bits";
import { BillButton, CallWaiterButton } from "./service-actions";

type Order = CustomerStateData["orders"][number];

const STEPS: OrderStatus[] = ["PENDING", "ACCEPTED", "IN_PREPARATION", "READY", "DELIVERED"];

const STATUS_HINT: Record<OrderStatus, string> = {
  PENDING: "Čeka potvrdu konobara.",
  ACCEPTED: "Konobar je prihvatio narudžbu.",
  IN_PREPARATION: "Pripremamo vašu narudžbu.",
  READY: "Spremno. Konobar uskoro donosi do stola.",
  DELIVERED: "Prijatno!",
  REJECTED: "Narudžba nije prihvaćena.",
  CANCELLED: "Narudžba je otkazana.",
};

export function OrderView({ slug, placed }: { slug: string; placed: string | null }) {
  const restaurant = useRestaurant();
  const router = useRouter();
  const pathname = usePathname();
  const customer = useCustomerState(slug);
  const data = customer.data;
  const clearCart = useCart(slug, (s) => s.clear);

  const announced = useRef(false);
  useEffect(() => {
    if (!placed || announced.current) return;
    announced.current = true;
    toast.success(`Narudžba br. ${placed} je poslana`, { description: "Konobar je uskoro potvrđuje." });
    router.replace(pathname, { scroll: false });
  }, [placed, router, pathname]);

  const closed = data?.state === "VISIT_CLOSED" || data?.state === "REVOKED";
  useEffect(() => {
    if (closed) clearCart();
  }, [closed, clearCart]);

  return (
    <>
      <CustomerTopBar title="Vaša posjeta" backHref={`/r/${slug}/menu`} tableNumber={data?.table?.number} />
      <main className="mx-auto max-w-2xl px-4 pt-4 pb-16">
        {!data ? (
          customer.isError ? (
            <EmptyState
              icon={XCircle}
              title="Stanje narudžbi se nije učitalo"
              description="Provjerite vezu s internetom. Stranica se osvježava automatski."
            />
          ) : (
            <div className="space-y-4" aria-busy>
              <Skeleton className="h-28 rounded-2xl" />
              <Skeleton className="h-56 rounded-2xl" />
            </div>
          )
        ) : data.state === "NONE" ? (
          <EmptyState
            icon={QrCode}
            title="Nemate otvorenu posjetu"
            description="Skenirajte QR kod na svom stolu da biste naručili i pratili narudžbe."
            action={
              <Button asChild variant="outline">
                <Link href={`/r/${slug}/menu`}>Pregledaj meni</Link>
              </Button>
            }
          />
        ) : closed ? (
          <ClosedVisit data={data} restaurantName={restaurant.name} slug={slug} />
        ) : data.state === "EXPIRED" ? (
          <EmptyState
            icon={TimerOff}
            title="Sesija je istekla"
            description="Iz sigurnosnih razloga sesija traje ograničeno. Skenirajte QR kod na stolu ponovo, narudžbe ostaju sačuvane."
          />
        ) : (
          <div className="space-y-6">
            <BillSummary data={data} />
            {/* The bill can only be requested once something is on it (an approved order). */}
            {(data.bill?.totalMinor ?? 0) > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                <CallWaiterButton slug={slug} state={data} size="lg" className="h-14 text-[15px] whitespace-normal" />
                <BillButton slug={slug} state={data} size="lg" className="h-14 text-[15px] whitespace-normal" />
              </div>
            ) : (
              <CallWaiterButton
                slug={slug}
                state={data}
                size="lg"
                className="h-14 w-full text-[15px] whitespace-normal"
              />
            )}

            <section aria-labelledby="orders-heading" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 id="orders-heading" className="text-lg font-semibold">
                  Narudžbe
                </h2>
                {restaurant.orderingEnabled ? (
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/r/${slug}/menu`}>
                      <Plus />
                      Naruči još
                    </Link>
                  </Button>
                ) : null}
              </div>
              {data.orders.length === 0 ? (
                <EmptyState
                  icon={ReceiptText}
                  title="Još niste naručili"
                  description="Odaberite iz menija, narudžba će se pojaviti ovdje."
                  action={
                    <Button asChild className="bg-brand text-brand-foreground hover:bg-brand/90">
                      <Link href={`/r/${slug}/menu`}>Otvori meni</Link>
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-6 pt-2">
                  {data.orders.map((o) => (
                    <OrderTicket key={o.id} order={o} slug={slug} />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </>
  );
}

function BillSummary({ data }: { data: CustomerStateData }) {
  const bill = data.bill;
  // Orders waiting for the waiter are not on the bill yet – show them separately so 0,00 KM isn't confusing.
  const pendingMinor = data.orders.filter((o) => o.status === "PENDING").reduce((n, o) => n + o.totalMinor, 0);
  const requested = bill?.status === "PAYMENT_REQUESTED";
  return (
    <div className="rounded-2xl bg-ink px-5 py-4 text-white">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm text-white/70">Ukupno za platiti</p>
          <p className="num text-3xl font-semibold tracking-tight">{formatMoney(bill?.totalMinor ?? 0)}</p>
        </div>
        <p className="pb-1 text-right text-sm text-white/80">
          {requested && bill?.requestedPaymentMethod
            ? `Račun zatražen, ${PAYMENT_METHOD_LABEL[bill.requestedPaymentMethod as PaymentMethod].toLowerCase()}`
            : "Plaćanje na kraju posjete"}
        </p>
      </div>
      {pendingMinor > 0 ? (
        <p className="num mt-2 border-t border-white/15 pt-2 text-sm text-white/70">
          Još {formatMoney(pendingMinor)} čeka potvrdu konobara.
        </p>
      ) : null}
    </div>
  );
}

function OrderTicket({ order, slug }: { order: Order; slug: string }) {
  const status = order.status as OrderStatus;
  const step = STEPS.indexOf(status);
  const failed = status === "REJECTED" || status === "CANCELLED";
  const cancel = useCustomerMutation<undefined>(slug, `orders/${order.id}/cancel`);

  return (
    <article
      className={cn("ticket px-4 pt-4 pb-4", failed && "opacity-80")}
      aria-label={`Narudžba br. ${order.orderNumber}`}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="num text-lg font-semibold">Narudžba br. {order.orderNumber}</h3>
          <p className="num text-sm text-[#5d6661]">Poslana u {formatTime(order.createdAt)}</p>
        </div>
        <OrderStatusPill status={status} label={ORDER_STATUS_LABEL[status]} />
      </header>

      {!failed ? (
        <div className="mt-4">
          <div className="grid grid-cols-5 gap-1" aria-hidden>
            {STEPS.map((s, i) => (
              <span
                key={s}
                className={cn(
                  "h-1.5 rounded-full",
                  i <= step ? "bg-brand" : "bg-[#e3e6e1]",
                  i === step && status !== "DELIVERED" && "animate-pulse",
                )}
              />
            ))}
          </div>
          <p className="mt-2 text-sm font-medium">{STATUS_HINT[status]}</p>
        </div>
      ) : (
        <p className="mt-3 rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-[#8a1f17]">
          {status === "REJECTED"
            ? `${STATUS_HINT.REJECTED} ${order.rejectionReason ? `Razlog: ${order.rejectionReason}` : ""}`
            : `${STATUS_HINT.CANCELLED} ${order.cancellationReason ?? ""}`}
        </p>
      )}

      <ul className="mt-4 space-y-2 border-t border-dashed border-[#d9ddd6] pt-3">
        {order.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-3 text-sm">
            <div className="min-w-0">
              <p>
                <span className="num font-semibold">{i.quantity}×</span> {i.productName}
              </p>
              {i.note ? <p className="text-[#5d6661] italic">{i.note}</p> : null}
              {!failed && ["IN_PROGRESS", "READY"].includes(i.status) && status !== "READY" ? (
                <p className="text-xs font-medium text-[var(--status-prep)]">
                  {ITEM_STATUS_LABEL[i.status as OrderItemStatus]}
                </p>
              ) : null}
            </div>
            <span className={cn("num whitespace-nowrap", failed && "line-through")}>
              {formatMoney(i.lineTotalMinor)}
            </span>
          </li>
        ))}
      </ul>
      {order.note ? <p className="mt-3 text-sm text-[#5d6661]">Napomena: {order.note}</p> : null}

      <footer className="mt-3 flex items-center justify-between border-t border-dashed border-[#d9ddd6] pt-3">
        <span className="text-sm font-medium">Ukupno</span>
        <span className={cn("num text-lg font-semibold", failed && "line-through opacity-60")}>
          {formatMoney(order.totalMinor)}
        </span>
      </footer>

      {status === "PENDING" ? (
        <Confirm
          trigger={
            <Button
              variant="outline"
              className="mt-3 w-full border-[#d9ddd6] bg-transparent text-[#1b201e]"
              disabled={cancel.isPending}
            >
              Otkaži narudžbu
            </Button>
          }
          title={`Otkazati narudžbu br. ${order.orderNumber}?`}
          description="Narudžbu možete otkazati dok je konobar ne prihvati."
          confirmLabel="Otkaži narudžbu"
          destructive
          onConfirm={() =>
            cancel.mutate(undefined, {
              onSuccess: () => toast.success(`Narudžba br. ${order.orderNumber} je otkazana`),
              onError: (e) => toast.error(errorMessage(e)),
            })
          }
        />
      ) : null}
    </article>
  );
}

function ClosedVisit({
  data,
  restaurantName,
  slug,
}: {
  data: CustomerStateData;
  restaurantName: string;
  slug: string;
}) {
  const paid = data.bill?.status === "PAID";
  return (
    <div className="space-y-6 pt-6 text-center">
      <div className="mx-auto grid size-16 place-items-center rounded-full bg-brand text-brand-foreground">
        <CircleCheckBig className="size-8" aria-hidden />
      </div>
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold">Hvala na posjeti!</h2>
        <p className="text-muted-foreground">
          {paid
            ? `Račun od ${formatMoney(data.bill!.totalMinor)} je plaćen. ${restaurantName} vas rado čeka ponovo.`
            : `Posjeta je zatvorena. ${restaurantName} vas rado čeka ponovo.`}
        </p>
      </div>
      <p className="text-sm text-muted-foreground">Za novu narudžbu skenirajte QR kod na stolu.</p>
      <Button asChild variant="outline">
        <Link href={`/r/${slug}/menu`}>Pregledaj meni</Link>
      </Button>
    </div>
  );
}
