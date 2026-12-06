"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, MessageSquareText, Send, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/shared/feedback";
import { api, ApiError, errorMessage } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useCart, type CartLine } from "@/stores/cart.store";
import { useCustomerState, useMenu, type MenuProduct } from "@/features/customer/hooks";
import type { SubmitOrderInput } from "@/features/orders/schemas";
import { useRestaurant } from "./restaurant-context";
import { CustomerTopBar, Notice, ProductImage, QuantityStepper } from "./bits";
import { orderBlockedReason } from "./menu-view";

interface SubmitResult {
  id: string;
  orderNumber: number;
  duplicate: boolean;
}

export function CartView({ slug }: { slug: string }) {
  const restaurant = useRestaurant();
  const router = useRouter();
  const qc = useQueryClient();
  const menu = useMenu(slug);
  const customer = useCustomerState(slug);
  const canOrder = restaurant.orderingEnabled && customer.data?.state === "VALID";

  const lines = useCart(slug, (s) => s.lines);
  const orderNote = useCart(slug, (s) => s.orderNote);
  const { setQuantity, setNote, setOrderNote, remove, clear, ensureIdempotencyKey } = useCart(slug, (s) => s);

  // Reconcile the stored cart with the live menu: current prices, removed or unavailable products.
  const products = useMemo(() => {
    const m = new Map<string, MenuProduct>();
    for (const c of menu.data?.categories ?? []) for (const p of c.products) m.set(p.id, p);
    return m;
  }, [menu.data]);
  const view = lines.map((l) => {
    const p = products.get(l.productId);
    return {
      line: l,
      priceMinor: p?.priceMinor ?? l.priceMinor,
      // Removed from the menu or switched off since it was added to the cart.
      unavailable: menu.data ? !p || !p.available : false,
    };
  });
  const totalMinor = view.reduce((n, v) => n + v.priceMinor * v.line.quantity, 0);
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const blocked = view.some((v) => v.unavailable);
  const overLimit = lines.some((l) => l.quantity > restaurant.maxItemQuantity);

  const submit = useMutation({
    mutationFn: (body: SubmitOrderInput) => api<SubmitResult>(`/api/r/${slug}/orders`, { method: "POST", body }),
    onSuccess: (order) => {
      clear();
      void qc.invalidateQueries({ queryKey: ["customer-state", slug] });
      router.replace(`/r/${slug}/order?placed=${order.orderNumber}`);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "PRODUCT_UNAVAILABLE") void menu.refetch();
      if (error instanceof ApiError && error.code === "SESSION_EXPIRED") void customer.refetch();
      toast.error(errorMessage(error));
    },
  });

  const send = () =>
    submit.mutate({
      idempotencyKey: ensureIdempotencyKey(),
      note: orderNote.trim() || null,
      items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, note: l.note.trim() || null })),
    });

  return (
    <>
      <CustomerTopBar title="Vaša korpa" backHref={`/r/${slug}/menu`} tableNumber={customer.data?.table?.number} />
      <main className="mx-auto max-w-2xl px-4 pt-4 pb-44">
        {lines.length === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title="Korpa je prazna"
            description="Dodajte nešto iz menija pa se vratite ovdje da pošaljete narudžbu."
            action={
              <Button asChild size="lg" className="bg-brand text-brand-foreground hover:bg-brand/90">
                <Link href={`/r/${slug}/menu`}>Nazad na meni</Link>
              </Button>
            }
          />
        ) : (
          <div className="space-y-5">
            {customer.isSuccess && !canOrder ? (
              <Notice icon={AlertTriangle} tone="warning" title="Narudžba se ne može poslati">
                {orderBlockedReason(restaurant.orderingEnabled, customer.data?.state)}
              </Notice>
            ) : null}

            <ul className="divide-y rounded-2xl border bg-card">
              {view.map(({ line, priceMinor, unavailable }) => (
                <CartRow
                  key={line.key}
                  line={line}
                  priceMinor={priceMinor}
                  unavailable={unavailable}
                  max={restaurant.maxItemQuantity}
                  onQuantity={(q) => (q <= 0 ? remove(line.key) : setQuantity(line.key, q))}
                  onNote={(n) => setNote(line.key, n)}
                />
              ))}
            </ul>

            <div className="space-y-1.5">
              <Label htmlFor="order-note">Napomena za cijelu narudžbu (nije obavezno)</Label>
              <Textarea
                id="order-note"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                maxLength={300}
                rows={2}
                placeholder="npr. donesite sve odjednom"
                className="bg-card"
              />
            </div>

            <dl className="space-y-1 rounded-2xl bg-muted px-4 py-3">
              <div className="flex justify-between text-sm text-muted-foreground">
                <dt>Broj artikala</dt>
                <dd className="num">{count}</dd>
              </div>
              <div className="flex items-baseline justify-between">
                <dt className="font-semibold">Ukupno</dt>
                <dd className="num text-xl font-semibold">{formatMoney(totalMinor)}</dd>
              </div>
            </dl>
            <p className="text-xs text-muted-foreground">
              Narudžbu prvo potvrđuje konobar. Plaćate na kraju posjete, gotovinom ili karticom.
            </p>
          </div>
        )}
      </main>

      {lines.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur">
          <div className="mx-auto max-w-2xl space-y-2 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {blocked ? (
              <p className="text-center text-sm font-medium text-destructive">
                Uklonite proizvode koji više nisu dostupni.
              </p>
            ) : overLimit ? (
              <p className="text-center text-sm font-medium text-destructive">
                Najviše {restaurant.maxItemQuantity} komada istog proizvoda po narudžbi.
              </p>
            ) : null}
            <Button
              size="xl"
              className="num h-14 w-full rounded-2xl bg-brand text-base text-brand-foreground hover:bg-brand/90"
              disabled={!canOrder || blocked || overLimit || submit.isPending}
              onClick={send}
            >
              <Send />
              {submit.isPending ? "Šaljem narudžbu…" : `Pošalji narudžbu ${formatMoney(totalMinor)}`}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function CartRow({
  line,
  priceMinor,
  unavailable,
  max,
  onQuantity,
  onNote,
}: {
  line: CartLine;
  priceMinor: number;
  unavailable: boolean;
  max: number;
  onQuantity: (q: number) => void;
  onNote: (n: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <li className={cn("flex gap-3 p-3", unavailable && "bg-destructive/5")}>
      <ProductImage src={line.imageUrl} alt="" sizes="64px" className="size-16 rounded-xl" muted={unavailable} />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="leading-snug font-medium">{line.name}</p>
            <p className="num text-sm text-muted-foreground">{formatMoney(priceMinor)}</p>
            {unavailable ? <p className="text-sm font-medium text-destructive">Više nije dostupno</p> : null}
          </div>
          <p className="num pt-0.5 font-semibold">{formatMoney(priceMinor * line.quantity)}</p>
        </div>
        {editing ? (
          <Textarea
            autoFocus
            value={line.note}
            onChange={(e) => onNote(e.target.value)}
            onBlur={() => setEditing(false)}
            maxLength={200}
            rows={2}
            placeholder="npr. bez šećera"
            aria-label={`Napomena za ${line.name}`}
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex max-w-full items-center gap-1.5 text-left text-sm text-muted-foreground hover:text-foreground"
          >
            <MessageSquareText className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{line.note ? line.note : "Dodaj napomenu"}</span>
          </button>
        )}
        <QuantityStepper
          value={line.quantity}
          onChange={onQuantity}
          max={max}
          allowRemove
          label={`Količina za ${line.name}`}
        />
      </div>
    </li>
  );
}
