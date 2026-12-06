"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { uuidv4 } from "@/lib/uuid";

/**
 * Customer cart (client-side only; prices here are for display – the server re-prices every order).
 * One persisted cart per restaurant. The idempotency key is created on the first submit attempt and
 * kept until the order succeeds or the cart changes, so network retries never create duplicates.
 */
export interface CartLine {
  key: string;
  productId: string;
  name: string;
  priceMinor: number;
  imageUrl: string | null;
  quantity: number;
  note: string;
}

interface CartState {
  lines: CartLine[];
  orderNote: string;
  idempotencyKey: string | null;
  add: (p: Omit<CartLine, "key" | "quantity" | "note">, quantity?: number, note?: string) => void;
  setQuantity: (key: string, quantity: number) => void;
  setNote: (key: string, note: string) => void;
  setOrderNote: (note: string) => void;
  remove: (key: string) => void;
  clear: () => void;
  ensureIdempotencyKey: () => string;
}

/** Hard upper bound (matches the API schema); the per-restaurant limit is enforced in the UI and on the server. */
const MAX_QTY = 99;

function lineKey(productId: string, note: string) {
  return `${productId}::${note.trim().toLowerCase()}`;
}

const stores = new Map<string, ReturnType<typeof createCartStore>>();

function createCartStore(slug: string) {
  return create<CartState>()(
    persist(
      (set, get) => ({
        lines: [],
        orderNote: "",
        idempotencyKey: null,
        add: (p, quantity = 1, note = "") =>
          set((s) => {
            const key = lineKey(p.productId, note);
            const existing = s.lines.find((l) => l.key === key);
            const lines = existing
              ? s.lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + quantity) } : l))
              : [...s.lines, { ...p, key, quantity: Math.min(MAX_QTY, quantity), note: note.trim() }];
            return { lines, idempotencyKey: null };
          }),
        setQuantity: (key, quantity) =>
          set((s) => ({
            lines:
              quantity <= 0
                ? s.lines.filter((l) => l.key !== key)
                : s.lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_QTY, quantity) } : l)),
            idempotencyKey: null,
          })),
        setNote: (key, note) =>
          set((s) => ({ lines: s.lines.map((l) => (l.key === key ? { ...l, note } : l)), idempotencyKey: null })),
        setOrderNote: (orderNote) => set({ orderNote, idempotencyKey: null }),
        remove: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key), idempotencyKey: null })),
        clear: () => set({ lines: [], orderNote: "", idempotencyKey: null }),
        ensureIdempotencyKey: () => {
          const current = get().idempotencyKey;
          if (current) return current;
          const key = uuidv4();
          set({ idempotencyKey: key });
          return key;
        },
      }),
      {
        name: `smartorder-cart-${slug}`,
        storage: createJSONStorage(() => localStorage),
        version: 1,
        // Rehydrated after mount (see useCart) so server and first client render match.
        skipHydration: true,
      },
    ),
  );
}

/** Cart hook bound to one restaurant. */
export function useCart<T>(slug: string, selector: (s: CartState) => T): T {
  let store = stores.get(slug);
  if (!store) {
    store = createCartStore(slug);
    stores.set(slug, store);
  }
  const bound = store;
  useEffect(() => {
    if (!bound.persist.hasHydrated()) void bound.persist.rehydrate();
  }, [bound]);
  return bound(selector);
}

export function cartTotals(lines: CartLine[]) {
  return {
    count: lines.reduce((n, l) => n + l.quantity, 0),
    totalMinor: lines.reduce((n, l) => n + l.priceMinor * l.quantity, 0),
  };
}
