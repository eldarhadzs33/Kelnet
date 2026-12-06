"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Minus, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { MenuData } from "@/features/customer/hooks";
import { useStaffAction } from "@/components/staff/use-staff-action";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "dj");

/** Waiter enters an order for guests who don't use their phone. Accepted immediately. */
export function ManualOrderDialog({
  open,
  onOpenChange,
  tableId,
  tableNumber,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tableId: string;
  tableNumber: number;
}) {
  const menu = useQuery({
    queryKey: ["staff-menu"],
    queryFn: () => api<MenuData>("/api/staff/menu"),
    enabled: open,
    staleTime: 30_000,
  });
  const [query, setQuery] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const action = useStaffAction([["waiter"]]);

  const products = useMemo(
    () => (menu.data?.categories ?? []).flatMap((c) => c.products.map((p) => ({ ...p, category: c.name }))),
    [menu.data],
  );
  const shown = useMemo(() => {
    const q = fold(query.trim());
    const list = q ? products.filter((p) => fold(`${p.name} ${p.category}`).includes(q)) : products;
    // Category headings only in the unfiltered list.
    return list.map((p, i) => ({ ...p, header: !q && list[i - 1]?.category !== p.category ? p.category : null }));
  }, [products, query]);
  const chosen = products.filter((p) => (qty[p.id] ?? 0) > 0);
  const total = chosen.reduce((n, p) => n + p.priceMinor * qty[p.id]!, 0);
  const max = menu.data?.restaurant.maxItemQuantity ?? 20;

  const set = (id: string, value: number) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(max, value)) }));
  const reset = () => {
    setQty({});
    setNote("");
    setQuery("");
  };

  const submit = () =>
    action.mutate(
      {
        url: "/api/staff/orders",
        body: {
          tableId,
          note: note.trim() || null,
          items: chosen.map((p) => ({ productId: p.id, quantity: qty[p.id]! })),
        },
        success: `Narudžba za sto ${tableNumber} je unesena`,
      },
      {
        onSuccess: () => {
          reset();
          onOpenChange(false);
        },
      },
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-3 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nova narudžba, sto {tableNumber}</DialogTitle>
          <DialogDescription>Ručno unesena narudžba odmah se prihvata i šalje na pripremu.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pretraži proizvode"
            className="pl-9"
            aria-label="Pretraži proizvode"
          />
        </div>
        <div className="-mx-6 min-h-0 flex-1 overflow-y-auto px-6">
          {!menu.data ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : (
            <ul>
              {shown.map((p) => {
                const header = p.header;
                const n = qty[p.id] ?? 0;
                return (
                  <li key={p.id}>
                    {header ? (
                      <p className="sticky top-0 z-10 bg-background pt-3 pb-1 text-xs font-semibold text-muted-foreground">
                        {header}
                      </p>
                    ) : null}
                    <div className={cn("flex items-center gap-3 border-b py-2", !p.available && "opacity-50")}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        <p className="num text-xs text-muted-foreground">
                          {formatMoney(p.priceMinor)}
                          {!p.available ? ", nedostupno" : ""}
                        </p>
                      </div>
                      {p.available ? (
                        n === 0 ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => set(p.id, 1)}
                            aria-label={`Dodaj ${p.name}`}
                          >
                            <Plus />
                            Dodaj
                          </Button>
                        ) : (
                          <div className="flex items-center gap-1">
                            <Button
                              size="icon-sm"
                              variant="outline"
                              onClick={() => set(p.id, n - 1)}
                              aria-label="Manje"
                            >
                              <Minus />
                            </Button>
                            <span className="num w-7 text-center text-sm font-semibold">{n}</span>
                            <Button size="icon-sm" variant="outline" onClick={() => set(p.id, n + 1)} aria-label="Više">
                              <Plus />
                            </Button>
                          </div>
                        )
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Napomena za kuhinju ili šank (nije obavezno)"
          rows={1}
          maxLength={300}
          aria-label="Napomena"
        />
        <DialogFooter className="items-center sm:justify-between">
          <p className="num text-sm text-muted-foreground">
            {chosen.length === 0
              ? "Odaberite proizvode"
              : `${chosen.reduce((n, p) => n + qty[p.id]!, 0)} kom, ${formatMoney(total)}`}
          </p>
          <Button disabled={chosen.length === 0 || action.isPending} onClick={submit}>
            {action.isPending ? "Šaljem…" : "Unesi narudžbu"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
