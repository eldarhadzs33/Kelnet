"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Archive,
  Flame,
  FolderPlus,
  Trash2,
  MoreHorizontal,
  Pencil,
  Plus,
  UtensilsCrossed,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState, PageHeader } from "@/components/shared/feedback";
import { Confirm } from "@/components/shared/confirm";
import { DeleteDialog } from "@/components/shared/delete-dialog";
import { formatDateTime } from "@/lib/time";
import { ProductImage } from "@/components/customer/bits";
import { api, fieldErrors } from "@/lib/api-client";
import { formatMoney, minorToInput, parseMoneyInput } from "@/lib/money";
import { STATION_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Jsonify } from "@/lib/jsonify";
import type { PreparationStation } from "@/generated/prisma/enums";
import type { listMenuForManager } from "@/server/services/menu.service";
import { ImageUpload } from "./image-upload";
import { useManagerMutation } from "./use-manager-mutation";

type MenuData = Jsonify<Awaited<ReturnType<typeof listMenuForManager>>>;
type Category = MenuData["categories"][number];
type ArchivedCategory = MenuData["archivedCategories"][number];
type Product = Category["products"][number];

const MENU_KEY = ["manager", "menu"];

export function MenuEditor() {
  const menu = useQuery({ queryKey: MENU_KEY, queryFn: () => api<MenuData>("/api/manager/categories") });
  const categories = useMemo(() => menu.data?.categories ?? [], [menu.data]);
  const archivedCategories = menu.data?.archivedCategories ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = categories.find((c) => c.id === selectedId) ?? categories[0] ?? null;
  const [categoryDialog, setCategoryDialog] = useState<{ category: Category | null } | null>(null);
  const [productDialog, setProductDialog] = useState<{ product: Product | null; categoryId: string } | null>(null);
  const mutate = useManagerMutation([MENU_KEY]);

  const move = (index: number, dir: -1 | 1) => {
    const ids = categories.map((c) => c.id);
    const target = index + dir;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    mutate.mutate({ url: "/api/manager/categories/reorder", body: { ids } });
  };

  return (
    <>
      <PageHeader
        title="Meni"
        description="Kategorije i proizvodi kako ih vide gosti. Promjene su vidljive odmah."
        actions={
          <>
            <Button variant="outline" onClick={() => setCategoryDialog({ category: null })}>
              <FolderPlus />
              Nova kategorija
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setProductDialog({ product: null, categoryId: selected.id })}
            >
              <Plus />
              Novi proizvod
            </Button>
          </>
        }
      />

      {!menu.data ? (
        <div className="grid gap-4 md:grid-cols-[280px_1fr]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      ) : categories.length === 0 ? (
        <EmptyState
          icon={UtensilsCrossed}
          title="Meni je prazan"
          description="Dodajte prvu kategoriju, npr. Kafa ili Hrana."
          action={<Button onClick={() => setCategoryDialog({ category: null })}>Nova kategorija</Button>}
          className="rounded-xl border border-dashed"
        />
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-[280px_1fr]">
          <nav aria-label="Kategorije" className="rounded-xl border bg-card p-2">
            <ul className="space-y-0.5">
              {categories.map((c, i) => {
                const active = c.id === selected?.id;
                const live = c.products.filter((p) => !p.archivedAt).length;
                return (
                  <li key={c.id} className={cn("group flex items-center gap-1 rounded-lg pr-1", active && "bg-muted")}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-2 text-left text-sm"
                      aria-current={active ? "true" : undefined}
                    >
                      <span className={cn("truncate font-medium", !c.active && "text-muted-foreground line-through")}>
                        {c.name}
                      </span>
                      <span className="num text-xs text-muted-foreground">{live}</span>
                    </button>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={`Pomjeri ${c.name} gore`}
                      disabled={i === 0 || mutate.isPending}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={`Pomjeri ${c.name} dolje`}
                      disabled={i === categories.length - 1 || mutate.isPending}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {selected ? (
            <CategoryPanel
              key={selected.id}
              category={selected}
              onEditCategory={() => setCategoryDialog({ category: selected })}
              onNewProduct={() => setProductDialog({ product: null, categoryId: selected.id })}
              onEditProduct={(p) => setProductDialog({ product: p, categoryId: selected.id })}
            />
          ) : null}
        </div>
      )}

      {archivedCategories.length > 0 ? <ArchivedCategories categories={archivedCategories} /> : null}

      {categoryDialog ? (
        <CategoryDialog
          category={categoryDialog.category}
          onClose={() => setCategoryDialog(null)}
          onCreated={setSelectedId}
        />
      ) : null}
      {productDialog ? (
        <ProductDialog
          product={productDialog.product}
          categoryId={productDialog.categoryId}
          categories={categories}
          onClose={() => setProductDialog(null)}
        />
      ) : null}
    </>
  );
}

function ArchivedCategories({ categories }: { categories: ArchivedCategory[] }) {
  const mutate = useManagerMutation([MENU_KEY]);
  const [deleting, setDeleting] = useState<ArchivedCategory | null>(null);

  return (
    <section className="mt-6 rounded-xl border bg-card" aria-labelledby="archived-cats">
      <header className="border-b p-4">
        <h2 id="archived-cats" className="flex items-center gap-2 text-lg font-semibold">
          <Archive className="size-5 text-muted-foreground" aria-hidden />
          Arhivirane kategorije ({categories.length})
        </h2>
        <p className="text-sm text-muted-foreground">
          Skrivene su od gostiju. Vratite kategoriju u meni ili je obrišite zauvijek.
        </p>
      </header>
      <ul className="divide-y">
        {categories.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{c.name}</p>
              <p className="text-xs text-muted-foreground">
                {c._count.products} proizvoda · arhivirano {formatDateTime(c.archivedAt!)}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={mutate.isPending}
                onClick={() =>
                  mutate.mutate({
                    url: `/api/manager/categories/${c.id}/restore`,
                    success: `${c.name} je vraćena u meni`,
                  })
                }
              >
                <ArchiveRestore />
                Vrati u meni
              </Button>
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDeleting(c)}>
                <Trash2 />
                Obriši
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <DeleteDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Trajno obrisati kategoriju ${deleting?.name ?? ""}?`}
        description={
          <>
            <p>Kategorija i svi njeni proizvodi ({deleting?._count.products ?? 0}) brišu se zauvijek.</p>
            <p>Ako je bilo koji od proizvoda ikada naručen, brisanje nije moguće. Tada je ostavite arhiviranu.</p>
          </>
        }
        onConfirm={() =>
          deleting &&
          mutate.mutate({
            url: `/api/manager/categories/${deleting.id}/permanent`,
            method: "DELETE",
            success: "Kategorija je trajno obrisana",
          })
        }
      />
    </section>
  );
}

function CategoryPanel({
  category,
  onEditCategory,
  onNewProduct,
  onEditProduct,
}: {
  category: Category;
  onEditCategory: () => void;
  onNewProduct: () => void;
  onEditProduct: (p: Product) => void;
}) {
  const mutate = useManagerMutation([MENU_KEY]);
  const live = category.products.filter((p) => !p.archivedAt);
  const archived = category.products.filter((p) => p.archivedAt);
  const [showArchived, setShowArchived] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deletingCategory, setDeletingCategory] = useState(false);

  return (
    <section className="rounded-xl border bg-card" aria-labelledby="cat-title">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
        <div>
          <h2 id="cat-title" className="text-lg font-semibold">
            {category.name}
            {!category.active ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">(skriveno od gostiju)</span>
            ) : null}
          </h2>
          {category.description ? <p className="text-sm text-muted-foreground">{category.description}</p> : null}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onEditCategory}>
            <Pencil />
            Uredi kategoriju
          </Button>
          <Confirm
            trigger={
              <Button variant="ghost" size="sm">
                <Archive />
                Arhiviraj
              </Button>
            }
            title={`Arhivirati kategoriju ${category.name}?`}
            description="Kategorija i njeni proizvodi nestaju iz menija. Historija narudžbi ostaje sačuvana."
            confirmLabel="Arhiviraj"
            destructive
            onConfirm={() =>
              mutate.mutate({
                url: `/api/manager/categories/${category.id}`,
                method: "DELETE",
                success: "Kategorija je arhivirana",
              })
            }
          />
          <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDeletingCategory(true)}>
            <Trash2 />
            Obriši
          </Button>
        </div>
      </header>

      {live.length === 0 ? (
        <EmptyState
          icon={UtensilsCrossed}
          title="Nema proizvoda u ovoj kategoriji"
          action={
            <Button size="sm" onClick={onNewProduct}>
              <Plus />
              Novi proizvod
            </Button>
          }
        />
      ) : (
        <ul className="divide-y">
          {live.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3">
              <ProductImage
                src={p.imageUrl}
                alt=""
                sizes="56px"
                className="size-14 shrink-0 rounded-lg"
                muted={!p.available}
              />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-medium">
                  {p.name}
                  {p.popular ? <Flame className="size-3.5 text-amber-ink" aria-label="Popularno" /> : null}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  <span className="num">{formatMoney(p.priceMinor)}</span>,{" "}
                  {STATION_LABEL[p.station as PreparationStation]}
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <span
                  className={cn(
                    "hidden sm:inline",
                    p.available ? "text-muted-foreground" : "font-medium text-destructive",
                  )}
                >
                  {p.available ? "Dostupno" : "Nedostupno"}
                </span>
                <Switch
                  checked={p.available}
                  aria-label={`${p.name} dostupno`}
                  onCheckedChange={(available) =>
                    mutate.mutate({
                      url: `/api/staff/products/${p.id}/availability`,
                      body: { available },
                      success: available ? `${p.name} je dostupan` : `${p.name} je označen kao nedostupan`,
                    })
                  }
                />
              </label>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Radnje za ${p.name}`}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => onEditProduct(p)}>
                    <Pencil />
                    Uredi
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() =>
                      mutate.mutate({
                        url: `/api/manager/products/${p.id}/archive`,
                        body: { archived: true },
                        success: `${p.name} je arhiviran`,
                      })
                    }
                  >
                    <Archive />
                    Arhiviraj
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeletingProduct(p)}>
                    <Trash2 />
                    Obriši trajno
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 ? (
        <div className="border-t p-4">
          <Button variant="ghost" size="sm" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived}>
            <Archive />
            Arhivirani proizvodi ({archived.length})
          </Button>
          {showArchived ? (
            <ul className="mt-2 divide-y rounded-lg border">
              {archived.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="text-muted-foreground">
                    {p.name}, <span className="num">{formatMoney(p.priceMinor)}</span>
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      mutate.mutate({
                        url: `/api/manager/products/${p.id}/archive`,
                        body: { archived: false },
                        success: `${p.name} je vraćen u meni`,
                      })
                    }
                  >
                    <ArchiveRestore />
                    Vrati u meni
                  </Button>
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDeletingProduct(p)}>
                    <Trash2 />
                    Obriši
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <DeleteDialog
        open={deletingProduct !== null}
        onOpenChange={(o) => !o && setDeletingProduct(null)}
        title={`Trajno obrisati ${deletingProduct?.name ?? "proizvod"}?`}
        description={
          <>
            <p>Proizvod se briše zauvijek i ne može se vratiti.</p>
            <p>
              Ako je ikada naručen, brisanje nije moguće jer bi se izgubila historija narudžbi. Tada ga arhivirajte.
            </p>
          </>
        }
        onConfirm={() =>
          deletingProduct &&
          mutate.mutate({
            url: `/api/manager/products/${deletingProduct.id}`,
            method: "DELETE",
            success: `${deletingProduct.name} je trajno obrisan`,
          })
        }
      />
      <DeleteDialog
        open={deletingCategory}
        onOpenChange={setDeletingCategory}
        title={`Trajno obrisati kategoriju ${category.name}?`}
        description={
          <>
            <p>Kategorija i svi njeni proizvodi ({category.products.length}) brišu se zauvijek.</p>
            <p>Ako je bilo koji od proizvoda ikada naručen, brisanje nije moguće. Tada kategoriju arhivirajte.</p>
          </>
        }
        onConfirm={() =>
          mutate.mutate({
            url: `/api/manager/categories/${category.id}/permanent`,
            method: "DELETE",
            success: "Kategorija je trajno obrisana",
          })
        }
      />
    </section>
  );
}

const categoryForm = z.object({
  name: z.string().trim().min(2, "Naziv je obavezan.").max(60),
  description: z.string().trim().max(200),
  active: z.boolean(),
});

function CategoryDialog({
  category,
  onClose,
  onCreated,
}: {
  category: Category | null;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const mutate = useManagerMutation<{ id: string }>([MENU_KEY]);
  const form = useForm<z.infer<typeof categoryForm>>({
    resolver: zodResolver(categoryForm),
    defaultValues: {
      name: category?.name ?? "",
      description: category?.description ?? "",
      active: category?.active ?? true,
    },
  });
  const submit = form.handleSubmit((values) =>
    mutate.mutate(
      {
        url: category ? `/api/manager/categories/${category.id}` : "/api/manager/categories",
        method: category ? "PUT" : "POST",
        body: { ...values, description: values.description || null },
        success: category ? "Kategorija je sačuvana" : "Kategorija je dodana",
      },
      {
        onSuccess: (res) => {
          if (!category && res?.id) onCreated(res.id);
          onClose();
        },
      },
    ),
  );
  const errors = form.formState.errors;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{category ? "Uredi kategoriju" : "Nova kategorija"}</DialogTitle>
            <DialogDescription>Kategorije se prikazuju gostima kao kartice na vrhu menija.</DialogDescription>
          </DialogHeader>
          <Field label="Naziv" htmlFor="c-name" error={errors.name?.message}>
            <Input id="c-name" {...form.register("name")} aria-invalid={Boolean(errors.name)} autoFocus />
          </Field>
          <Field label="Opis (nije obavezno)" htmlFor="c-desc" error={errors.description?.message}>
            <Textarea id="c-desc" rows={2} {...form.register("description")} />
          </Field>
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                <span>
                  <span className="font-medium">Vidljiva gostima</span>
                  <span className="block text-muted-foreground">Isključite za sezonske kategorije.</span>
                </span>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </label>
            )}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Odustani
            </Button>
            <Button type="submit" disabled={mutate.isPending}>
              {mutate.isPending ? "Čuvam…" : "Sačuvaj"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const productForm = z.object({
  categoryId: z.string().uuid("Odaberite kategoriju."),
  name: z.string().trim().min(2, "Naziv je obavezan.").max(80),
  description: z.string().trim().max(400),
  price: z.string().refine((v) => parseMoneyInput(v) !== null, "Unesite cijenu, npr. 3,50."),
  station: z.enum(["KITCHEN", "BAR", "WAITER"]),
  available: z.boolean(),
  popular: z.boolean(),
  imageUrl: z.string().nullable(),
});
type ProductFormValues = z.infer<typeof productForm>;

function ProductDialog({
  product,
  categoryId,
  categories,
  onClose,
}: {
  product: Product | null;
  categoryId: string;
  categories: Category[];
  onClose: () => void;
}) {
  const mutate = useManagerMutation([MENU_KEY]);
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productForm),
    defaultValues: {
      categoryId: product?.categoryId ?? categoryId,
      name: product?.name ?? "",
      description: product?.description ?? "",
      price: product ? minorToInput(product.priceMinor) : "",
      station: (product?.station as ProductFormValues["station"]) ?? "KITCHEN",
      available: product?.available ?? true,
      popular: product?.popular ?? false,
      imageUrl: product?.imageUrl ?? null,
    },
  });
  const errors = form.formState.errors;

  // Map server-side validation messages onto the form fields.
  useEffect(() => {
    if (!mutate.error) return;
    for (const [key, message] of Object.entries(fieldErrors(mutate.error))) {
      const field = key === "priceMinor" ? "price" : key;
      if (field in form.getValues()) form.setError(field as keyof ProductFormValues, { message });
    }
  }, [mutate.error, form]);

  const submit = form.handleSubmit((v) =>
    mutate.mutate(
      {
        url: product ? `/api/manager/products/${product.id}` : "/api/manager/products",
        method: product ? "PUT" : "POST",
        body: {
          categoryId: v.categoryId,
          name: v.name,
          description: v.description || null,
          priceMinor: parseMoneyInput(v.price)!,
          station: v.station,
          available: v.available,
          popular: v.popular,
          imageUrl: v.imageUrl,
        },
        success: product ? "Proizvod je sačuvan" : "Proizvod je dodan u meni",
      },
      { onSuccess: onClose },
    ),
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{product ? `Uredi: ${product.name}` : "Novi proizvod"}</DialogTitle>
            <DialogDescription>
              {product
                ? "Promjena cijene važi za nove narudžbe; postojeće zadržavaju staru cijenu."
                : "Proizvod se odmah pojavljuje u meniju."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
            <div className="space-y-4">
              <Field label="Naziv" htmlFor="p-name" error={errors.name?.message}>
                <Input id="p-name" {...form.register("name")} aria-invalid={Boolean(errors.name)} />
              </Field>
              <Field label="Opis" htmlFor="p-desc" error={errors.description?.message}>
                <Textarea id="p-desc" rows={3} {...form.register("description")} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Cijena (KM)" htmlFor="p-price" error={errors.price?.message}>
                  <Input
                    id="p-price"
                    inputMode="decimal"
                    placeholder="3,50"
                    {...form.register("price")}
                    aria-invalid={Boolean(errors.price)}
                  />
                </Field>
                <Field label="Priprema" htmlFor="p-station">
                  <Controller
                    control={form.control}
                    name="station"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="p-station" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="KITCHEN">Kuhinja</SelectItem>
                          <SelectItem value="BAR">Šank</SelectItem>
                          <SelectItem value="WAITER">Konobar</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
              </div>
              <Field label="Kategorija" htmlFor="p-cat" error={errors.categoryId?.message}>
                <Controller
                  control={form.control}
                  name="categoryId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="p-cat" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <div className="grid gap-2 sm:grid-cols-2">
                <Controller
                  control={form.control}
                  name="available"
                  render={({ field }) => (
                    <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm font-medium">
                      Dostupno
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </label>
                  )}
                />
                <Controller
                  control={form.control}
                  name="popular"
                  render={({ field }) => (
                    <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm font-medium">
                      Oznaka „Popularno”
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </label>
                  )}
                />
              </div>
            </div>
            <Controller
              control={form.control}
              name="imageUrl"
              render={({ field }) => (
                <ImageUpload value={field.value} onChange={field.onChange} label="Slika proizvoda" />
              )}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Odustani
            </Button>
            <Button type="submit" disabled={mutate.isPending}>
              {mutate.isPending ? "Čuvam…" : "Sačuvaj proizvod"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
