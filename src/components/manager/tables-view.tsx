"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Download,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RefreshCcw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState, PageHeader } from "@/components/shared/feedback";
import { api } from "@/lib/api-client";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Jsonify } from "@/lib/jsonify";
import type { listTablesForManager } from "@/server/services/table.service";
import { Field } from "./menu-editor";
import { DeleteDialog } from "@/components/shared/delete-dialog";
import { useManagerMutation } from "./use-manager-mutation";

type TableRow = Jsonify<Awaited<ReturnType<typeof listTablesForManager>>>[number];
const KEY = ["manager", "tables"];

export function TablesView() {
  const q = useQuery({ queryKey: KEY, queryFn: () => api<{ tables: TableRow[] }>("/api/manager/tables") });
  const [editing, setEditing] = useState<{ table: TableRow | null } | null>(null);
  const [rotating, setRotating] = useState<TableRow | null>(null);
  const [deleting, setDeleting] = useState<TableRow | null>(null);
  const mutate = useManagerMutation([KEY]);
  const tables = q.data?.tables ?? [];

  return (
    <>
      <PageHeader
        title="Stolovi i QR kodovi"
        description="Svaki sto ima svoj tajni QR kod. Gosti ga skeniraju da otvore meni i naruče."
        actions={
          <>
            <Button asChild variant="outline">
              <a href="/manager/tables/print" target="_blank" rel="noopener">
                <Printer />
                Štampaj sve kartice
              </a>
            </Button>
            <Button onClick={() => setEditing({ table: null })}>
              <Plus />
              Novi sto
            </Button>
          </>
        }
      />

      {!q.data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-72" />
          ))}
        </div>
      ) : tables.length === 0 ? (
        <EmptyState
          icon={QrCode}
          title="Još nema stolova"
          description="Dodajte stolove da biste dobili QR kodove za štampu."
          className="rounded-xl border border-dashed"
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tables.map((t) => (
            <li key={t.id} className={cn("flex flex-col rounded-xl border bg-card", !t.active && "opacity-60")}>
              <div className="flex items-start justify-between gap-2 p-4 pb-2">
                <div>
                  <p className="num text-xl font-semibold">Sto {t.number}</p>
                  <p className="text-sm text-muted-foreground">
                    {t.name === `Sto ${t.number}` ? "" : `${t.name}, `}
                    {t.capacity} mjesta
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Radnje za sto ${t.number}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing({ table: t })}>
                      <Pencil />
                      Uredi
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a href={t.qrUrl} target="_blank" rel="noopener">
                        <ExternalLink />
                        Otvori kao gost
                      </a>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => setRotating(t)}>
                      <RefreshCcw />
                      Novi QR kod
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(t)}>
                      <Trash2 />
                      Obriši sto
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="mx-4 grid aspect-square place-items-center rounded-lg border bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- authenticated SVG endpoint, not optimisable */}
                <img
                  src={`/api/manager/tables/${t.id}/qr?format=svg&v=${encodeURIComponent(t.qrTokenRotatedAt ?? "0")}`}
                  alt={`QR kod za sto ${t.number}`}
                  className="size-full"
                  loading="lazy"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 p-4 pt-3 text-xs">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-medium",
                    t.active
                      ? "bg-[color-mix(in_oklab,var(--status-free)_12%,transparent)] text-[var(--status-free)]"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {t.active ? "Aktivan" : "Neaktivan"}
                </span>
                {t.occupied ? (
                  <span className="rounded-full bg-[color-mix(in_oklab,var(--status-occupied)_12%,transparent)] px-2 py-0.5 font-medium text-[var(--status-occupied)]">
                    Zauzet
                  </span>
                ) : null}
              </div>
              <div className="mt-auto grid grid-cols-2 gap-2 border-t p-3">
                <Button asChild variant="outline" size="sm">
                  <a href={`/api/manager/tables/${t.id}/qr?format=png&download=1`} download>
                    <Download />
                    PNG
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={`/manager/tables/${t.id}/print`} target="_blank" rel="noopener">
                    <Printer />
                    Štampaj
                  </a>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing ? (
        <TableDialog
          table={editing.table}
          nextNumber={Math.max(0, ...tables.map((t) => t.number)) + 1}
          onClose={() => setEditing(null)}
        />
      ) : null}

      <DeleteDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Trajno obrisati sto ${deleting?.number ?? ""}?`}
        description={
          <>
            <p>Sto i njegov QR kod brišu se zauvijek. Odštampani kodovi prestaju važiti.</p>
            <p>Ako je za stolom ikada bilo posjeta, brisanje nije moguće. Tada sto deaktivirajte.</p>
          </>
        }
        onConfirm={() =>
          deleting &&
          mutate.mutate({
            url: `/api/manager/tables/${deleting.id}`,
            method: "DELETE",
            success: `Sto ${deleting.number} je trajno obrisan`,
          })
        }
      />

      <AlertDialog open={rotating !== null} onOpenChange={(o) => !o && setRotating(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Novi QR kod za sto {rotating?.number}?</AlertDialogTitle>
            <AlertDialogDescription>
              Stari QR kod odmah prestaje raditi. Odštampajte i postavite novu karticu na sto. Koristite ovo ako je kod
              fotografisan ili zloupotrijebljen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Odustani</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() =>
                rotating &&
                mutate.mutate({
                  url: `/api/manager/tables/${rotating.id}/rotate-qr`,
                  success: `Sto ${rotating.number} ima novi QR kod`,
                })
              }
            >
              Generiši novi kod
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

const tableForm = z.object({
  number: z.coerce.number<string>().int().min(1, "Broj mora biti od 1 do 999.").max(999, "Broj mora biti od 1 do 999."),
  name: z.string().trim().min(1, "Naziv je obavezan.").max(40),
  capacity: z.coerce.number<string>().int().min(1, "Najmanje 1 mjesto.").max(50, "Najviše 50 mjesta."),
  active: z.boolean(),
});

function TableDialog({
  table,
  nextNumber,
  onClose,
}: {
  table: TableRow | null;
  nextNumber: number;
  onClose: () => void;
}) {
  const mutate = useManagerMutation([KEY]);
  const form = useForm<z.input<typeof tableForm>, unknown, z.output<typeof tableForm>>({
    resolver: zodResolver(tableForm),
    defaultValues: {
      number: String(table?.number ?? nextNumber),
      name: table?.name ?? `Sto ${nextNumber}`,
      capacity: String(table?.capacity ?? 4),
      active: table?.active ?? true,
    },
  });
  const errors = form.formState.errors;
  const submit = form.handleSubmit((v) =>
    mutate.mutate(
      {
        url: table ? `/api/manager/tables/${table.id}` : "/api/manager/tables",
        method: table ? "PUT" : "POST",
        body: v,
        success: table ? "Sto je sačuvan" : `Sto ${v.number} je dodan`,
      },
      { onSuccess: onClose },
    ),
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{table ? `Uredi sto ${table.number}` : "Novi sto"}</DialogTitle>
            <DialogDescription>{table ? "QR kod ostaje isti." : "QR kod se generiše automatski."}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Broj stola" htmlFor="t-num" error={errors.number?.message}>
              <Input
                id="t-num"
                inputMode="numeric"
                {...form.register("number")}
                aria-invalid={Boolean(errors.number)}
              />
            </Field>
            <Field label="Broj mjesta" htmlFor="t-cap" error={errors.capacity?.message}>
              <Input
                id="t-cap"
                inputMode="numeric"
                {...form.register("capacity")}
                aria-invalid={Boolean(errors.capacity)}
              />
            </Field>
          </div>
          <Field label="Naziv" htmlFor="t-name" error={errors.name?.message} hint="npr. Sto 5 ili Terasa 2">
            <Input id="t-name" {...form.register("name")} />
          </Field>
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                <span>
                  <span className="font-medium">Aktivan</span>
                  <span className="block text-muted-foreground">Neaktivan sto ne prima QR narudžbe.</span>
                </span>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </label>
            )}
          />
          {table?.qrTokenRotatedAt ? (
            <p className="text-xs text-muted-foreground">
              QR kod zadnji put promijenjen {formatDateTime(table.qrTokenRotatedAt)}.
            </p>
          ) : null}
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
