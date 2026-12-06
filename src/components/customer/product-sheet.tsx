"use client";

import { useState } from "react";
import { Flame, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/money";
import { useCart } from "@/stores/cart.store";
import type { MenuProduct } from "@/features/customer/hooks";
import { ProductImage, QuantityStepper } from "./bits";

export function ProductSheet({
  slug,
  product,
  onOpenChange,
  canOrder,
  orderBlockedReason,
  maxQuantity,
}: {
  slug: string;
  product: MenuProduct | null;
  onOpenChange: (open: boolean) => void;
  canOrder: boolean;
  orderBlockedReason: string;
  maxQuantity: number;
}) {
  return (
    <Sheet open={product !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] w-full max-w-xl gap-0 overflow-y-auto rounded-t-3xl border-0 p-0"
        showCloseButton={false}
        // Don't focus the note field on open: on phones that would pop up the keyboard over the photo.
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <SheetClose
          className="absolute top-3 right-3 z-10 grid size-10 place-items-center rounded-full bg-white/90 text-[#1b201e] shadow-md backdrop-blur"
          aria-label="Zatvori"
        >
          <X className="size-5" />
        </SheetClose>
        {product ? (
          <ProductDetail
            key={product.id}
            slug={slug}
            product={product}
            canOrder={canOrder}
            orderBlockedReason={orderBlockedReason}
            maxQuantity={maxQuantity}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ProductDetail({
  slug,
  product,
  canOrder,
  orderBlockedReason,
  maxQuantity,
  onDone,
}: {
  slug: string;
  product: MenuProduct;
  canOrder: boolean;
  orderBlockedReason: string;
  maxQuantity: number;
  onDone: () => void;
}) {
  const add = useCart(slug, (s) => s.add);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");

  const submit = () => {
    add(
      { productId: product.id, name: product.name, priceMinor: product.priceMinor, imageUrl: product.imageUrl },
      quantity,
      note,
    );
    toast.success(`${quantity}× ${product.name} u korpi`);
    onDone();
  };

  return (
    <>
      <ProductImage
        src={product.imageUrl}
        alt={product.name}
        sizes="(min-width: 640px) 576px, 100vw"
        className="aspect-[4/3] w-full rounded-t-3xl"
        muted={!product.available}
        priority
      />
      <div className="space-y-5 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-4">
            <SheetTitle className="text-2xl leading-tight font-semibold">{product.name}</SheetTitle>
            <span className="num pt-1 text-lg font-semibold whitespace-nowrap">{formatMoney(product.priceMinor)}</span>
          </div>
          {product.popular ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-ink">
              <Flame className="size-3.5" aria-hidden />
              Popularno
            </span>
          ) : null}
          <SheetDescription className="text-base leading-relaxed text-muted-foreground">
            {product.description || "Bez dodatnog opisa."}
          </SheetDescription>
        </div>

        {!product.available ? (
          <p className="rounded-xl bg-muted px-4 py-3 text-sm font-medium">
            Ovaj proizvod trenutno nije dostupan. Pogledajte nešto drugo iz ponude.
          </p>
        ) : canOrder ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="item-note">Napomena (nije obavezno)</Label>
              <Textarea
                id="item-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={200}
                rows={2}
                placeholder="npr. bez šećera, više leda"
              />
            </div>
            <div className="flex items-center gap-3">
              <QuantityStepper
                value={quantity}
                onChange={setQuantity}
                max={maxQuantity}
                size="lg"
                label={`Količina za ${product.name}`}
              />
              <Button
                size="xl"
                className="num flex-1 rounded-full bg-brand text-brand-foreground hover:bg-brand/90"
                onClick={submit}
              >
                <Plus />
                Dodaj za {formatMoney(product.priceMinor * quantity)}
              </Button>
            </div>
          </>
        ) : (
          <p className="rounded-xl bg-muted px-4 py-3 text-sm">{orderBlockedReason}</p>
        )}
      </div>
    </>
  );
}
