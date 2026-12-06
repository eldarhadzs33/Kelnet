"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Building2, ChefHat, Plus, Search, Wine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/shared/feedback";
import { api } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { RestaurantMark, RestaurantStatusPill, SubscriptionPill } from "./pills";
import { CreateRestaurantDialog } from "./create-restaurant-dialog";
import { ADMIN_KEYS, type AdminRestaurantRow } from "./types";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "dj").toLowerCase();

export function RestaurantsView({ openCreate = false }: { openCreate?: boolean }) {
  const router = useRouter();
  const q = useQuery({
    queryKey: ADMIN_KEYS.restaurants,
    queryFn: () => api<{ restaurants: AdminRestaurantRow[] }>("/api/admin/restaurants"),
  });
  const [creating, setCreating] = useState(openCreate);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");

  const all = q.data?.restaurants;
  const rows = useMemo(() => {
    const needle = fold(search.trim());
    return (all ?? []).filter(
      (r) =>
        (status === "ALL" || r.status === status) &&
        (!needle || fold(`${r.name} ${r.city ?? ""} ${r.slug}`).includes(needle)),
    );
  }, [all, search, status]);

  return (
    <>
      <PageHeader
        title="Objekti"
        description="Restorani i kafići koji koriste SmartOrder."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus />
            Novi objekat
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3" role="search" aria-label="Filteri objekata">
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Naziv, grad ili slug"
            aria-label="Pretraži objekte"
            className="pl-9"
          />
        </div>
        <ToggleGroup
          type="single"
          variant="outline"
          value={status}
          onValueChange={(v) => v && setStatus(v as StatusFilter)}
          aria-label="Status objekta"
        >
          <ToggleGroupItem value="ALL" className="px-3">
            Svi
          </ToggleGroupItem>
          <ToggleGroupItem value="ACTIVE" className="px-3">
            Aktivni
          </ToggleGroupItem>
          <ToggleGroupItem value="INACTIVE" className="px-3">
            Neaktivni
          </ToggleGroupItem>
        </ToggleGroup>
        {all ? (
          <p className="text-sm text-muted-foreground">
            {rows.length === all.length ? `${all.length} ukupno` : `${rows.length} od ${all.length}`}
          </p>
        ) : null}
      </div>

      {!all ? (
        <Skeleton className="h-80 rounded-xl" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={all.length === 0 ? "Još nema objekata" : "Nijedan objekat ne odgovara filteru"}
          description={all.length === 0 ? "Registrujte prvi restoran ili kafić." : "Promijenite pretragu ili status."}
          className="rounded-xl border border-dashed"
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-56">Objekat</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Pretplata</TableHead>
                <TableHead>Ekrani</TableHead>
                <TableHead className="text-right">Stolovi</TableHead>
                <TableHead className="text-right">Osoblje</TableHead>
                <TableHead className="text-right whitespace-nowrap">Narudžbe, 30 dana</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow
                  key={r.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/admin/restaurants/${r.id}`)}
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <RestaurantMark name={r.name} color={r.primaryColor} logoUrl={r.logoUrl} />
                      <div className="min-w-0">
                        <Link
                          href={`/admin/restaurants/${r.id}`}
                          className="font-medium hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {r.name}
                        </Link>
                        <p className="text-sm text-muted-foreground">
                          {[r.city, r.businessType].filter(Boolean).join(", ") || r.slug}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <RestaurantStatusPill status={r.status} />
                  </TableCell>
                  <TableCell>
                    {r.subscription ? (
                      <div className="flex flex-col items-start gap-1">
                        <SubscriptionPill status={r.subscription.status} />
                        <span className="num text-xs text-muted-foreground">
                          {formatMoney(r.subscription.monthlyPriceMinor)} mjesečno
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm text-muted-foreground">Nema</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <ModuleChips modules={r.modules} />
                  </TableCell>
                  <TableCell className="num text-right">{r.tables}</TableCell>
                  <TableCell className="num text-right">{r.staff}</TableCell>
                  <TableCell className="num text-right">{r.orders30d.toLocaleString("bs-BA")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {creating ? <CreateRestaurantDialog onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function ModuleChips({ modules }: { modules: string[] }) {
  const kitchen = modules.includes("KITCHEN_DISPLAY");
  const bar = modules.includes("BAR_DISPLAY");
  if (!kitchen && !bar) return <span className="text-sm text-muted-foreground">Samo konobar</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {kitchen ? (
        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium">
          <ChefHat className="size-3.5" aria-hidden />
          Kuhinja
        </span>
      ) : null}
      {bar ? (
        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium">
          <Wine className="size-3.5" aria-hidden />
          Šank
        </span>
      ) : null}
    </div>
  );
}
