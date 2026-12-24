"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { KeyRound, MoreHorizontal, Pencil, Trash2, UserPlus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState, PageHeader } from "@/components/shared/feedback";
import { api } from "@/lib/api-client";
import { ROLE_LABEL } from "@/lib/labels";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Jsonify } from "@/lib/jsonify";
import type { listStaff } from "@/server/services/staff.service";
import { STAFF_ROLES } from "@/features/staff/schemas";
import { Field } from "./menu-editor";
import { DeleteDialog } from "@/components/shared/delete-dialog";
import { useManagerMutation } from "./use-manager-mutation";

type Member = Jsonify<Awaited<ReturnType<typeof listStaff>>>[number];
const KEY = ["manager", "staff"];

export function StaffView() {
  const q = useQuery({ queryKey: KEY, queryFn: () => api<{ staff: Member[] }>("/api/manager/staff") });
  const [dialog, setDialog] = useState<
    { kind: "create" } | { kind: "edit"; member: Member } | { kind: "password"; member: Member } | null
  >(null);
  const [deleting, setDeleting] = useState<Member | null>(null);
  const mutate = useManagerMutation([KEY]);
  const staff = q.data?.staff ?? [];

  return (
    <>
      <PageHeader
        title="Osoblje"
        description="Nalozi za konobare, kuhinju, šank i menadžere. Deaktivirani nalog se odmah odjavljuje."
        actions={
          <Button onClick={() => setDialog({ kind: "create" })}>
            <UserPlus />
            Novi zaposlenik
          </Button>
        }
      />
      <div className="rounded-xl border bg-card">
        {!q.data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : staff.length === 0 ? (
          <EmptyState icon={UsersRound} title="Nema zaposlenih" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ime</TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                <TableHead>Uloga</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Zadnja prijava</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Radnje</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {staff.map((m) => (
                <TableRow key={m.membershipId} className={cn(!m.active && "text-muted-foreground")}>
                  <TableCell className="font-medium">
                    {m.name}
                    {m.isSelf ? <span className="ml-2 text-xs font-normal text-muted-foreground">(vi)</span> : null}
                    <span className="block text-xs font-normal text-muted-foreground md:hidden">{m.email}</span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{m.email}</TableCell>
                  <TableCell>{ROLE_LABEL[m.role as (typeof STAFF_ROLES)[number]]}</TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium",
                        m.active
                          ? "bg-[color-mix(in_oklab,var(--status-free)_12%,transparent)] text-[var(--status-free)]"
                          : "bg-muted",
                      )}
                    >
                      {m.active ? "Aktivan" : "Deaktiviran"}
                    </span>
                  </TableCell>
                  <TableCell className="num hidden lg:table-cell">
                    {m.lastLoginAt ? formatDateTime(m.lastLoginAt) : "Nikad"}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Radnje za ${m.name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setDialog({ kind: "edit", member: m })}>
                          <Pencil />
                          Uredi
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setDialog({ kind: "password", member: m })}>
                          <KeyRound />
                          Nova lozinka
                        </DropdownMenuItem>
                        {m.isSelf ? null : (
                          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(m)}>
                            <Trash2 />
                            Obriši nalog
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      <DeleteDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Trajno obrisati ${deleting?.name ?? "zaposlenika"}?`}
        description={
          <>
            <p>Nalog se briše zauvijek, a zaposlenik se više ne može prijaviti. Email se može ponovo koristiti.</p>
            <p>
              Naplate i zapisi aktivnosti koje je napravio ostaju, ali bez njegovog imena. Ako samo želite spriječiti
              prijavu, deaktivirajte nalog.
            </p>
          </>
        }
        onConfirm={() =>
          deleting &&
          mutate.mutate({
            url: `/api/manager/staff/${deleting.membershipId}`,
            method: "DELETE",
            success: `${deleting.name} je trajno obrisan`,
          })
        }
      />
      {dialog?.kind === "create" ? <CreateDialog onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "edit" ? <EditDialog member={dialog.member} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "password" ? <PasswordDialog member={dialog.member} onClose={() => setDialog(null)} /> : null}
    </>
  );
}

function RoleSelect({
  value,
  onChange,
  disabled,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  id: string;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STAFF_ROLES.map((r) => (
          <SelectItem key={r} value={r}>
            {ROLE_LABEL[r]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const createForm = z.object({
  name: z.string().trim().min(2, "Ime je obavezno.").max(80),
  email: z.string().trim().toLowerCase().email("Unesite ispravan email."),
  phone: z.string().trim().max(40),
  role: z.enum(STAFF_ROLES),
  password: z.string().min(8, "Lozinka mora imati najmanje 8 znakova.").max(100),
});

function CreateDialog({ onClose }: { onClose: () => void }) {
  const mutate = useManagerMutation([KEY]);
  const form = useForm<z.infer<typeof createForm>>({
    resolver: zodResolver(createForm),
    defaultValues: { name: "", email: "", phone: "", role: "WAITER", password: "" },
  });
  const e = form.formState.errors;
  const submit = form.handleSubmit((v) =>
    mutate.mutate(
      { url: "/api/manager/staff", body: { ...v, phone: v.phone || null }, success: `${v.name} je dodan u osoblje` },
      { onSuccess: onClose },
    ),
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Novi zaposlenik</DialogTitle>
            <DialogDescription>Zaposlenik se prijavljuje emailom i lozinkom koju mu date.</DialogDescription>
          </DialogHeader>
          <Field label="Ime i prezime" htmlFor="s-name" error={e.name?.message}>
            <Input id="s-name" {...form.register("name")} autoFocus />
          </Field>
          <Field label="Email" htmlFor="s-email" error={e.email?.message}>
            <Input id="s-email" type="email" autoComplete="off" {...form.register("email")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Telefon (nije obavezno)" htmlFor="s-phone">
              <Input id="s-phone" type="tel" {...form.register("phone")} />
            </Field>
            <Field label="Uloga" htmlFor="s-role">
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => <RoleSelect id="s-role" value={field.value} onChange={field.onChange} />}
              />
            </Field>
          </div>
          <Field label="Početna lozinka" htmlFor="s-pass" error={e.password?.message} hint="Najmanje 8 znakova.">
            <Input id="s-pass" type="text" autoComplete="new-password" {...form.register("password")} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Odustani
            </Button>
            <Button type="submit" disabled={mutate.isPending}>
              {mutate.isPending ? "Dodajem…" : "Dodaj zaposlenika"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const editForm = z.object({
  name: z.string().trim().min(2, "Ime je obavezno.").max(80),
  phone: z.string().trim().max(40),
  role: z.enum(STAFF_ROLES),
  active: z.boolean(),
});

function EditDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const mutate = useManagerMutation([KEY]);
  const form = useForm<z.infer<typeof editForm>>({
    resolver: zodResolver(editForm),
    defaultValues: {
      name: member.name,
      phone: member.phone ?? "",
      role: member.role as (typeof STAFF_ROLES)[number],
      active: member.active,
    },
  });
  const submit = form.handleSubmit((v) =>
    mutate.mutate(
      {
        url: `/api/manager/staff/${member.membershipId}`,
        method: "PUT",
        body: { ...v, phone: v.phone || null },
        success: "Promjene su sačuvane",
      },
      { onSuccess: onClose },
    ),
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Uredi: {member.name}</DialogTitle>
            <DialogDescription>{member.email}</DialogDescription>
          </DialogHeader>
          <Field label="Ime i prezime" htmlFor="e-name" error={form.formState.errors.name?.message}>
            <Input id="e-name" {...form.register("name")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Telefon" htmlFor="e-phone">
              <Input id="e-phone" type="tel" {...form.register("phone")} />
            </Field>
            <Field
              label="Uloga"
              htmlFor="e-role"
              hint={member.isSelf ? "Vlastitu ulogu ne možete mijenjati." : undefined}
            >
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => (
                  <RoleSelect id="e-role" value={field.value} onChange={field.onChange} disabled={member.isSelf} />
                )}
              />
            </Field>
          </div>
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                <span>
                  <span className="font-medium">Aktivan nalog</span>
                  <span className="block text-muted-foreground">Deaktiviran zaposlenik se ne može prijaviti.</span>
                </span>
                <Switch checked={field.value} onCheckedChange={field.onChange} disabled={member.isSelf} />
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

const passwordForm = z.object({ password: z.string().min(8, "Lozinka mora imati najmanje 8 znakova.").max(100) });

function PasswordDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const mutate = useManagerMutation([KEY]);
  const form = useForm<z.infer<typeof passwordForm>>({
    resolver: zodResolver(passwordForm),
    defaultValues: { password: "" },
  });
  const submit = form.handleSubmit((v) =>
    mutate.mutate(
      {
        url: `/api/manager/staff/${member.membershipId}/password`,
        body: v,
        success: `Lozinka za ${member.name} je promijenjena`,
      },
      { onSuccess: onClose },
    ),
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Nova lozinka</DialogTitle>
            <DialogDescription>Za {member.name}. Saopštite je zaposleniku lično.</DialogDescription>
          </DialogHeader>
          <Field label="Lozinka" htmlFor="pw" error={form.formState.errors.password?.message}>
            <Input id="pw" type="text" autoComplete="new-password" {...form.register("password")} autoFocus />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Odustani
            </Button>
            <Button type="submit" disabled={mutate.isPending}>
              Postavi lozinku
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
