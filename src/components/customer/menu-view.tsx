"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronRight,
  Clock3,
  Flame,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  TimerOff,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderStatusPill } from "@/components/shared/status";
import { EmptyState } from "@/components/shared/feedback";
import { formatMoney } from "@/lib/money";
import { ORDER_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/generated/prisma/enums";
import { cartTotals, useCart } from "@/stores/cart.store";
import { todaysHours } from "@/features/restaurants/hours";
import {
  useCustomerState,
  useMenu,
  type CustomerStateData,
  type MenuData,
  type MenuProduct,
} from "@/features/customer/hooks";
import { useRestaurant } from "./restaurant-context";
import { Notice, ProductImage, RestaurantLogo, TableChip } from "./bits";
import { ProductSheet } from "./product-sheet";
import { BillButton, CallWaiterButton } from "./service-actions";

export type MenuNotice = "waiting" | "disabled" | "invalid" | "rate" | null;

const ACTIVE_ORDER: string[] = ["PENDING", "ACCEPTED", "IN_PREPARATION", "READY"];

/** Case- and diacritic-insensitive search key ("Ćevapi" matches "cevapi"). */
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "dj");

export function orderBlockedReason(orderingEnabled: boolean, state: CustomerStateData["state"] | undefined) {
  if (!orderingEnabled) return "Naručivanje putem QR koda trenutno nije dostupno. Narudžbu primite od konobara.";
  if (state === "EXPIRED") return "Vaša sesija je istekla. Skenirajte QR kod na stolu ponovo.";
  if (state === "VISIT_CLOSED" || state === "REVOKED")
    return "Ova posjeta je zatvorena. Za novu narudžbu skenirajte QR kod na stolu.";
  return "Za narudžbu skenirajte QR kod na svom stolu.";
}

export function MenuView({
  slug,
  initialMenu,
  notice,
  welcome,
  qrToken,
}: {
  slug: string;
  initialMenu: MenuData | null;
  notice: MenuNotice;
  welcome: boolean;
  qrToken: string | null;
}) {
  const restaurant = useRestaurant();
  const router = useRouter();
  const pathname = usePathname();
  const menu = useMenu(slug, initialMenu);
  const customer = useCustomerState(slug);
  const state = customer.data?.state;
  const canOrder = restaurant.orderingEnabled && state === "VALID";
  const blockedReason = orderBlockedReason(restaurant.orderingEnabled, state);

  const lines = useCart(slug, (s) => s.lines);
  const add = useCart(slug, (s) => s.add);
  const { count, totalMinor } = cartTotals(lines);
  const inCart = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of lines) m.set(l.productId, (m.get(l.productId) ?? 0) + l.quantity);
    return m;
  }, [lines]);

  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<MenuProduct | null>(null);

  // Greet once after a QR scan, then drop the query string so a refresh doesn't repeat it.
  const greeted = useRef(false);
  const tableNumber = customer.data?.table?.number;
  useEffect(() => {
    if (!welcome || greeted.current || !tableNumber) return;
    greeted.current = true;
    toast.success(`Dobrodošli za sto ${tableNumber}`, { description: "Odaberite iz menija i pošaljite narudžbu." });
    router.replace(pathname, { scroll: false });
  }, [welcome, tableNumber, router, pathname]);

  const categories = useMemo(() => menu.data?.categories ?? [], [menu.data]);
  const results = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return null;
    return categories.flatMap((c) =>
      c.products.filter((p) => fold(`${p.name} ${p.description ?? ""} ${c.name}`).includes(q)),
    );
  }, [categories, query]);
  const popular = useMemo(
    () =>
      categories
        .flatMap((c) => c.products)
        .filter((p) => p.popular && p.available)
        .slice(0, 8),
    [categories],
  );

  const quickAdd = (p: MenuProduct) =>
    add({ productId: p.id, name: p.name, priceMinor: p.priceMinor, imageUrl: p.imageUrl });

  return (
    <>
      <MenuHero tableNumber={tableNumber} />

      <main className="relative z-10 mx-auto -mt-5 max-w-2xl rounded-t-3xl bg-background pb-44">
        <div className="space-y-3 px-4 pt-5 empty:hidden">
          <ScanNotice notice={notice} slug={slug} qrToken={qrToken} />
          {!notice && customer.isSuccess && !canOrder ? (
            <SessionNotice state={state} orderingEnabled={restaurant.orderingEnabled} />
          ) : null}
        </div>

        {menu.isError && !menu.data ? (
          <EmptyState
            icon={UtensilsCrossed}
            title="Meni se nije učitao"
            description="Provjerite vezu s internetom i pokušajte ponovo."
            action={
              <Button variant="outline" onClick={() => menu.refetch()}>
                <RefreshCw />
                Pokušaj ponovo
              </Button>
            }
          />
        ) : !menu.data ? (
          <MenuSkeleton />
        ) : (
          <>
            <CategoryBar categories={categories} query={query} onQuery={setQuery} />

            {results ? (
              <section className="px-4 pt-4" aria-label="Rezultati pretrage">
                {results.length === 0 ? (
                  <EmptyState
                    icon={Search}
                    title={`Nema rezultata za "${query.trim()}"`}
                    description="Probajte kraći pojam, npr. kafa, pizza ili čaj."
                  />
                ) : (
                  <ProductList
                    products={results}
                    inCart={inCart}
                    canOrder={canOrder}
                    onOpen={setSelected}
                    onQuickAdd={quickAdd}
                  />
                )}
              </section>
            ) : (
              <>
                {popular.length > 0 ? (
                  <section className="pt-5" aria-labelledby="popular-heading">
                    <h2 id="popular-heading" className="px-4 text-lg font-semibold">
                      Popularno
                    </h2>
                    <div className="mt-3 flex snap-x scroll-px-4 scrollbar-none gap-3 overflow-x-auto px-4 pb-1">
                      {popular.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelected(p)}
                          className="w-40 shrink-0 snap-start text-left"
                        >
                          <ProductImage
                            src={p.imageUrl}
                            alt=""
                            sizes="160px"
                            className="aspect-[4/3] w-full rounded-2xl"
                          />
                          <p className="mt-2 line-clamp-1 text-sm font-medium">{p.name}</p>
                          <p className="num text-sm text-muted-foreground">{formatMoney(p.priceMinor)}</p>
                        </button>
                      ))}
                    </div>
                  </section>
                ) : null}

                {categories.map((c) => (
                  <section
                    key={c.id}
                    id={`cat-${c.id}`}
                    data-category={c.id}
                    className="scroll-mt-32 px-4 pt-7"
                    aria-labelledby={`cat-h-${c.id}`}
                  >
                    <h2 id={`cat-h-${c.id}`} className="text-lg font-semibold">
                      {c.name}
                    </h2>
                    {c.description ? <p className="text-sm text-muted-foreground">{c.description}</p> : null}
                    <ProductList
                      products={c.products}
                      inCart={inCart}
                      canOrder={canOrder}
                      onOpen={setSelected}
                      onQuickAdd={quickAdd}
                    />
                  </section>
                ))}
              </>
            )}
          </>
        )}
      </main>

      <Dock slug={slug} state={customer.data} canOrder={canOrder} count={count} totalMinor={totalMinor} />

      <ProductSheet
        slug={slug}
        product={selected}
        onOpenChange={(open) => !open && setSelected(null)}
        canOrder={canOrder}
        orderBlockedReason={blockedReason}
        maxQuantity={Math.max(1, restaurant.maxItemQuantity - (selected ? (inCart.get(selected.id) ?? 0) : 0))}
      />
    </>
  );
}

function MenuHero({ tableNumber }: { tableNumber: number | undefined }) {
  const r = useRestaurant();
  // Server and client both compute "today" in Europe/Sarajevo; they can only differ across midnight.
  const [hours] = useState(() => todaysHours(r.openingHours));

  return (
    <header className="bg-brand text-brand-foreground">
      <div className="mx-auto max-w-2xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-10">
        <div className="flex items-center justify-between gap-3">
          <RestaurantLogo className="size-14 shadow-sm ring-1 ring-black/5" />
          {tableNumber ? <TableChip number={tableNumber} className="bg-white text-[#1b201e]" /> : null}
        </div>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">{r.name}</h1>
        {r.description ? (
          <p className="mt-1.5 max-w-prose text-[15px] leading-snug opacity-85">{r.description}</p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm opacity-85">
          {r.address || r.city ? (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4" aria-hidden />
              {r.address || r.city}
            </span>
          ) : null}
          {hours ? (
            <span className="inline-flex items-center gap-1.5" suppressHydrationWarning>
              <Clock3 className="size-4" aria-hidden />
              {hours.label}
            </span>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function ScanNotice({ notice, slug, qrToken }: { notice: MenuNotice; slug: string; qrToken: string | null }) {
  if (!notice) return null;
  const retry = qrToken ? (
    <Button asChild size="sm" variant="outline" className="bg-card">
      <a href={`/r/${slug}/table/${encodeURIComponent(qrToken)}`}>
        <RefreshCw />
        Pokušaj ponovo
      </a>
    </Button>
  ) : null;
  switch (notice) {
    case "waiting":
      return (
        <Notice icon={Clock3} tone="warning" title="Sto još nije otvoren" action={retry}>
          Konobar treba otvoriti vaš sto prije prve narudžbe. Meni možete pregledati u međuvremenu.
        </Notice>
      );
    case "disabled":
      return (
        <Notice icon={TimerOff} tone="warning" title="Naručivanje trenutno nije dostupno">
          Meni možete pregledati, a narudžbu primite od konobara.
        </Notice>
      );
    case "rate":
      return (
        <Notice icon={AlertTriangle} tone="warning" title="Previše pokušaja">
          Sačekajte minutu pa ponovo skenirajte QR kod na stolu.
        </Notice>
      );
    default:
      return (
        <Notice icon={QrCode} tone="danger" title="QR kod nije važeći">
          Kod je možda zamijenjen novim. Skenirajte kod koji je trenutno na stolu ili se obratite osoblju.
        </Notice>
      );
  }
}

function SessionNotice({
  state,
  orderingEnabled,
}: {
  state: CustomerStateData["state"] | undefined;
  orderingEnabled: boolean;
}) {
  if (!orderingEnabled) {
    return (
      <Notice icon={TimerOff} tone="warning" title="Naručivanje trenutno nije dostupno">
        Meni možete pregledati, a narudžbu primite od konobara.
      </Notice>
    );
  }
  if (state === "EXPIRED") {
    return (
      <Notice icon={TimerOff} tone="warning" title="Sesija je istekla">
        Skenirajte QR kod na stolu ponovo da biste nastavili s naručivanjem.
      </Notice>
    );
  }
  if (state === "VISIT_CLOSED" || state === "REVOKED") {
    return (
      <Notice icon={QrCode} title="Posjeta je zatvorena">
        Hvala na posjeti. Za novu narudžbu skenirajte QR kod na stolu.
      </Notice>
    );
  }
  return (
    <Notice icon={QrCode} title="Pregled menija">
      Za narudžbu skenirajte QR kod na svom stolu.
    </Notice>
  );
}

function CategoryBar({
  categories,
  query,
  onQuery,
}: {
  categories: MenuData["categories"];
  query: string;
  onQuery: (q: string) => void;
}) {
  const [active, setActive] = useState<string | null>(categories[0]?.id ?? null);
  const chipsRef = useRef<HTMLDivElement>(null);
  const locked = useRef(false);

  // Scroll-spy: the category whose heading crossed the upper part of the viewport is active.
  useEffect(() => {
    if (query) return;
    const sections = categories
      .map((c) => document.getElementById(`cat-${c.id}`))
      .filter((el): el is HTMLElement => el !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        if (locked.current) return;
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const id = visible[0]?.target.getAttribute("data-category");
        if (id) setActive(id);
      },
      { rootMargin: "-140px 0px -55% 0px" },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [categories, query]);

  // Keep the active chip visible without touching the page's vertical scroll.
  useEffect(() => {
    const bar = chipsRef.current;
    const chip = bar?.querySelector<HTMLElement>(`[data-chip="${active}"]`);
    if (!bar || !chip) return;
    bar.scrollTo({ left: chip.offsetLeft - bar.clientWidth / 2 + chip.clientWidth / 2, behavior: "smooth" });
  }, [active]);

  const jump = (id: string) => {
    setActive(id);
    // Ignore scroll-spy updates while the smooth scroll to the clicked category runs.
    locked.current = true;
    window.setTimeout(() => (locked.current = false), 800);
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="sticky top-0 z-20 border-b bg-background/95 pt-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="relative px-4">
        <Search
          className="pointer-events-none absolute top-1/2 left-7 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Pretraži meni"
          aria-label="Pretraži meni"
          className="h-11 rounded-full bg-card pr-10 pl-10 text-base"
          enterKeyHint="search"
        />
        {query ? (
          <button
            type="button"
            onClick={() => onQuery("")}
            className="absolute top-1/2 right-6 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted"
            aria-label="Obriši pretragu"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>
      <div
        ref={chipsRef}
        className={cn("flex scrollbar-none gap-2 overflow-x-auto px-4 py-3", query && "pointer-events-none opacity-40")}
        aria-label="Kategorije"
      >
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            data-chip={c.id}
            onClick={() => jump(c.id)}
            aria-current={active === c.id ? "true" : undefined}
            className={cn(
              "h-9 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors",
              active === c.id
                ? "border-transparent bg-foreground text-background"
                : "bg-card text-foreground hover:border-foreground/25",
            )}
          >
            {c.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function ProductList({
  products,
  inCart,
  canOrder,
  onOpen,
  onQuickAdd,
}: {
  products: MenuProduct[];
  inCart: Map<string, number>;
  canOrder: boolean;
  onOpen: (p: MenuProduct) => void;
  onQuickAdd: (p: MenuProduct) => void;
}) {
  return (
    <ul className="divide-y">
      {products.map((p) => {
        const qty = inCart.get(p.id) ?? 0;
        return (
          <li key={p.id} className="relative">
            <button
              type="button"
              onClick={() => onOpen(p)}
              className={cn("flex w-full gap-4 py-4 text-left", !p.available && "opacity-70")}
            >
              <div className="min-w-0 flex-1">
                <h3 className="leading-snug font-medium">{p.name}</h3>
                {p.description ? (
                  <p className="mt-1 line-clamp-2 text-sm leading-snug text-muted-foreground">{p.description}</p>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="num font-semibold">{formatMoney(p.priceMinor)}</span>
                  {!p.available ? (
                    <span className="text-xs font-semibold text-muted-foreground">Trenutno nedostupno</span>
                  ) : p.popular ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-ink">
                      <Flame className="size-3.5" aria-hidden />
                      Popularno
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="relative shrink-0">
                <ProductImage
                  src={p.imageUrl}
                  alt=""
                  sizes="112px"
                  className="size-28 rounded-2xl"
                  muted={!p.available}
                />
                {qty > 0 ? (
                  <span className="num absolute top-1.5 left-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-brand px-1.5 text-xs font-bold text-brand-foreground shadow">
                    {qty}
                  </span>
                ) : null}
              </div>
            </button>
            {canOrder && p.available ? (
              <button
                type="button"
                onClick={() => onQuickAdd(p)}
                className="absolute right-1.5 bottom-5.5 grid size-9 place-items-center rounded-full bg-card text-foreground shadow-md ring-1 ring-black/5 transition-transform active:scale-90"
                aria-label={`Dodaj ${p.name} u korpu`}
              >
                <Plus className="size-5" />
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function Dock({
  slug,
  state,
  canOrder,
  count,
  totalMinor,
}: {
  slug: string;
  state: CustomerStateData | undefined;
  canOrder: boolean;
  count: number;
  totalMinor: number;
}) {
  const active = state?.orders.find((o) => ACTIVE_ORDER.includes(o.status));
  const orderCount = state?.orders.length ?? 0;
  const showVisitLink = state?.state === "VALID" && orderCount > 0;

  if (!showVisitLink && !(canOrder && count > 0) && state?.state !== "VALID") return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-background via-background/85 to-transparent pt-8">
      <div className="pointer-events-auto mx-auto max-w-2xl space-y-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {showVisitLink ? (
          <Link
            href={`/r/${slug}/order`}
            className="flex h-12 items-center gap-3 rounded-2xl border bg-card px-3 shadow-sm"
          >
            {active ? (
              <>
                <OrderStatusPill
                  status={active.status as OrderStatus}
                  label={ORDER_STATUS_LABEL[active.status as OrderStatus]}
                />
                <span className="num min-w-0 flex-1 truncate text-sm text-muted-foreground">
                  Narudžba br. {active.orderNumber}
                </span>
              </>
            ) : (
              <span className="min-w-0 flex-1 truncate pl-1 text-sm font-medium">Vaše narudžbe i račun</span>
            )}
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        ) : null}

        {canOrder && count > 0 ? (
          <Link
            href={`/r/${slug}/cart`}
            className="flex h-14 items-center gap-3 rounded-2xl bg-brand px-4 text-brand-foreground shadow-lg shadow-black/15 transition-transform active:scale-[0.99]"
            aria-live="polite"
          >
            <span className="num grid size-8 place-items-center rounded-full bg-white/20 text-sm font-bold">
              {count}
            </span>
            <span className="flex-1 font-semibold">Pregledaj korpu</span>
            <span className="num font-semibold">{formatMoney(totalMinor)}</span>
          </Link>
        ) : state?.state === "VALID" ? (
          <div className="grid grid-cols-2 gap-2">
            <CallWaiterButton slug={slug} state={state} size="lg" className="h-12 text-sm whitespace-normal" />
            <BillButton slug={slug} state={state} size="lg" className="h-12 text-sm whitespace-normal" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function MenuSkeleton() {
  return (
    <div className="space-y-6 px-4 pt-5" aria-busy>
      <Skeleton className="h-11 rounded-full" />
      <div className="flex gap-2">
        {[80, 110, 90, 120].map((w) => (
          <Skeleton key={w} className="h-9 rounded-full" style={{ width: w }} />
        ))}
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex gap-4">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-5/6" />
            <Skeleton className="h-4 w-16" />
          </div>
          <Skeleton className="size-28 rounded-2xl" />
        </div>
      ))}
    </div>
  );
}
