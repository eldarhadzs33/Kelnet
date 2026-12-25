"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CalendarClock, CircleAlert, CircleCheck, MoreHorizontal, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader } from "@/components/shared/feedback";
import { Confirm } from "@/components/shared/confirm";
import { TimeField24 } from "@/components/shared/time-field";
import { api } from "@/lib/api-client";
import { ROLE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Jsonify } from "@/lib/jsonify";
import type { listShiftsForManager } from "@/server/services/shift.service";
import { assignmentSchema, shiftSchema } from "@/features/shifts/schemas";
import { describeTableNumbers, formatRange, isOvernight, uncoveredTables } from "@/features/shifts/domain";
import { Field } from "./menu-editor";
import { useManagerMutation } from "./use-manager-mutation";

type ShiftsData = Jsonify<Awaited<ReturnType<typeof listShiftsForManager>>>;
type Shift = ShiftsData["shifts"][number];
type Assignment = Shift["assignments"][number];
type StaffOption = ShiftsData["staff"][number];

const KEY = ["manager", "shifts"];

export function ShiftsView() {
  const q = useQuery({ queryKey: KEY, queryFn: () => api<ShiftsData>("/api/manager/shifts") });
  const [shiftDialog, setShiftDialog] = useState<{ shift: Shift | null } | null>(null);
  const [assignmentDialog, setAssignmentDialog] = useState<{ shift: Shift; assignment: Assignment | null } | null>(
    null,
  );
  const data = q.data;

  return (
    <>
      <PageHeader
        title="Smjene i rejoni"
        description="Odredite smjene i koji konobar poslužuje koje stolove u svakoj smjeni. Dok smjena traje, konobar na svom ekranu vidi samo svoje stolove."
        actions={
          <Button onClick={() => setShiftDialog({ shift: null })}>
            <Plus />
            Nova smjena
          </Button>
        }
      />

      {!data ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : data.shifts.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Još nema smjena"
          description="Dodajte prvu smjenu, npr. Jutarnja 07:00–15:00, pa dodijelite stolove konobarima."
          action={<Button onClick={() => setShiftDialog({ shift: null })}>Nova smjena</Button>}
          className="rounded-xl border border-dashed"
        />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {data.shifts.map((shift) => (
            <ShiftCard
              key={shift.id}
              shift={shift}
              tableNumbers={data.tableNumbers}
              onEdit={() => setShiftDialog({ shift })}
              onAssign={(assignment) => setAssignmentDialog({ shift, assignment })}
            />
          ))}
        </div>
      )}

      {shiftDialog ? <ShiftDialog shift={shiftDialog.shift} onClose={() => setShiftDialog(null)} /> : null}
      {assignmentDialog && data ? (
        <AssignmentDialog
          shift={assignmentDialog.shift}
          assignment={assignmentDialog.assignment}
          staff={data.staff}
          tableNumbers={data.tableNumbers}
          onClose={() => setAssignmentDialog(null)}
        />
      ) : null}
    </>
  );
}

function ShiftCard({
  shift,
  tableNumbers,
  onEdit,
  onAssign,
}: {
  shift: Shift;
  tableNumbers: number[];
  onEdit: () => void;
  onAssign: (assignment: Assignment | null) => void;
}) {
  const mutate = useManagerMutation([KEY]);
  const uncovered = uncoveredTables(tableNumbers, shift.assignments);
  const headingId = `shift-${shift.id}`;

  return (
    <section aria-labelledby={headingId} className="rounded-xl border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
        <div className="min-w-0">
          <h2 id={headingId} className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {shift.name}
            {shift.activeNow ? (
              <span className="rounded-full bg-[color-mix(in_oklab,var(--status-free)_12%,transparent)] px-2 py-0.5 text-xs font-medium text-[var(--status-free)]">
                Sada traje
              </span>
            ) : (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                Ne traje sada
              </span>
            )}
          </h2>
          <p className="num text-sm text-muted-foreground">
            {shift.startTime}–{shift.endTime}
            {isOvernight(shift) ? " (preko ponoći)" : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onEdit}>
            <Pencil />
            Uredi
          </Button>
          <Confirm
            trigger={
              <Button variant="ghost" size="sm" className="text-destructive">
                <Trash2 />
                Obriši
              </Button>
            }
            title={`Obrisati smjenu ${shift.name}?`}
            description={
              shift.assignments.length > 0
                ? `Brišu se i svi rejoni u ovoj smjeni (${shift.assignments.length}).`
                : "Smjena nema dodijeljenih rejona."
            }
            confirmLabel="Obriši smjenu"
            destructive
            onConfirm={() =>
              mutate.mutate({ url: `/api/manager/shifts/${shift.id}`, method: "DELETE", success: "Smjena je obrisana" })
            }
          />
        </div>
      </header>

      {shift.assignments.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nijedan sto još nije dodijeljen.</p>
      ) : (
        <ul className="divide-y">
          {shift.assignments.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-4 py-3">
              <span className="num grid h-9 min-w-16 place-items-center rounded-lg bg-muted px-2 text-sm font-semibold">
                {formatRange(a)}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("truncate font-medium", !a.active && "text-muted-foreground line-through")}>
                  {a.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {a.tableFrom === a.tableTo ? "Sto" : "Stolovi"} {formatRange(a)} · {ROLE_LABEL[a.role]}
                  {a.active ? "" : " · nalog deaktiviran"}
                </p>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Radnje za rejon ${formatRange(a)}`}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => onAssign(a)}>
                    <Pencil />
                    Uredi
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() =>
                      mutate.mutate({
                        url: `/api/manager/shift-assignments/${a.id}`,
                        method: "DELETE",
                        success: `Rejon ${formatRange(a)} je uklonjen`,
                      })
                    }
                  >
                    <Trash2 />
                    Ukloni rejon
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
        {tableNumbers.length === 0 ? (
          <span className="text-sm text-muted-foreground">Objekat još nema aktivnih stolova.</span>
        ) : uncovered.length > 0 ? (
          <span className="flex items-center gap-1.5 text-sm text-[var(--status-occupied)]">
            <CircleAlert className="size-4 shrink-0" aria-hidden />
            Bez konobara: <span className="num font-medium">{describeTableNumbers(uncovered)}</span>
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-sm text-[var(--status-free)]">
            <CircleCheck className="size-4 shrink-0" aria-hidden />
            Svi stolovi su pokriveni
          </span>
        )}
        <Button size="sm" onClick={() => onAssign(null)}>
          <Plus />
          Dodijeli stolove
        </Button>
      </footer>
    </section>
  );
}

function ShiftDialog({ shift, onClose }: { shift: Shift | null; onClose: () => void }) {
  const mutate = useManagerMutation([KEY]);
  const form = useForm<z.infer<typeof shiftSchema>>({
    resolver: zodResolver(shiftSchema),
    defaultValues: {
      name: shift?.name ?? "",
      startTime: shift?.startTime ?? "07:00",
      endTime: shift?.endTime ?? "15:00",
    },
  });
  const e = form.formState.errors;
  const submit = form.handleSubmit((values) =>
    mutate.mutate(
      {
        url: shift ? `/api/manager/shifts/${shift.id}` : "/api/manager/shifts",
        method: shift ? "PUT" : "POST",
        body: values,
        success: shift ? "Smjena je sačuvana" : "Smjena je dodana",
      },
      { onSuccess: onClose },
    ),
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{shift ? "Uredi smjenu" : "Nova smjena"}</DialogTitle>
            <DialogDescription>
              Smjena važi svaki dan. Ako kraj dođe prije početka, smjena traje preko ponoći (npr. 22:00–06:00).
            </DialogDescription>
          </DialogHeader>
          <Field label="Naziv" htmlFor="sh-name" error={e.name?.message}>
            <Input
              id="sh-name"
              placeholder="npr. Jutarnja"
              {...form.register("name")}
              aria-invalid={Boolean(e.name)}
              autoFocus
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="text-sm font-medium">Početak</span>
              <Controller
                control={form.control}
                name="startTime"
                render={({ field }) => (
                  <TimeField24 label="Početak smjene" value={field.value} onChange={field.onChange} />
                )}
              />
            </div>
            <div className="space-y-1.5">
              <span className="text-sm font-medium">Kraj</span>
              <Controller
                control={form.control}
                name="endTime"
                render={({ field }) => (
                  <TimeField24 label="Kraj smjene" value={field.value} onChange={field.onChange} />
                )}
              />
            </div>
          </div>
          {e.endTime?.message || e.startTime?.message ? (
            <p className="text-sm text-destructive" role="alert">
              {e.endTime?.message ?? e.startTime?.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Odustani
            </Button>
            <Button type="submit" disabled={mutate.isPending}>
              {mutate.isPending ? "Čuvam…" : shift ? "Sačuvaj" : "Dodaj smjenu"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AssignmentDialog({
  shift,
  assignment,
  staff,
  tableNumbers,
  onClose,
}: {
  shift: Shift;
  assignment: Assignment | null;
  staff: StaffOption[];
  tableNumbers: number[];
  onClose: () => void;
}) {
  const mutate = useManagerMutation([KEY]);
  // Suggest the first tables nobody serves yet in this shift.
  const free = uncoveredTables(tableNumbers, shift.assignments);
  const suggestedFrom = free[0] ?? 1;
  let suggestedTo = suggestedFrom;
  while (free.includes(suggestedTo + 1) && suggestedTo - suggestedFrom < 4) suggestedTo++;

  // A deactivated waiter on an existing section is still shown so the manager can reassign it.
  const options =
    assignment && !staff.some((s) => s.membershipId === assignment.membershipId)
      ? [
          ...staff,
          { membershipId: assignment.membershipId, name: `${assignment.name} (deaktiviran)`, role: assignment.role },
        ]
      : staff;

  const form = useForm<z.infer<typeof assignmentSchema>>({
    resolver: zodResolver(assignmentSchema),
    defaultValues: {
      membershipId: assignment?.membershipId ?? "",
      tableFrom: assignment?.tableFrom ?? suggestedFrom,
      tableTo: assignment?.tableTo ?? suggestedTo,
    },
  });
  const e = form.formState.errors;
  const submit = form.handleSubmit((values) =>
    mutate.mutate(
      {
        url: assignment
          ? `/api/manager/shift-assignments/${assignment.id}`
          : `/api/manager/shifts/${shift.id}/assignments`,
        method: assignment ? "PUT" : "POST",
        body: values,
        success: assignment ? "Rejon je sačuvan" : "Stolovi su dodijeljeni",
      },
      { onSuccess: onClose },
    ),
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{assignment ? "Uredi rejon" : "Dodijeli stolove"}</DialogTitle>
            <DialogDescription>
              {shift.name}, {shift.startTime}–{shift.endTime}. Jedan sto može imati samo jednog konobara u smjeni.
            </DialogDescription>
          </DialogHeader>
          {staff.length === 0 && !assignment ? (
            <p className="flex items-center gap-2 rounded-lg bg-muted p-3 text-sm">
              <UserRound className="size-4 shrink-0" aria-hidden />
              Nema aktivnih konobara. Dodajte ih u Osoblje.
            </p>
          ) : null}
          <Field label="Konobar" htmlFor="as-staff" error={e.membershipId?.message}>
            <Controller
              control={form.control}
              name="membershipId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="as-staff" className="w-full" aria-invalid={Boolean(e.membershipId)}>
                    <SelectValue placeholder="Odaberite konobara" />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((s) => (
                      <SelectItem key={s.membershipId} value={s.membershipId}>
                        {s.name}
                        {s.role === "MANAGER" ? ` (${ROLE_LABEL.MANAGER.toLowerCase()})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Od stola" htmlFor="as-from" error={e.tableFrom?.message}>
              <Input
                id="as-from"
                type="number"
                inputMode="numeric"
                min={1}
                max={999}
                {...form.register("tableFrom", { valueAsNumber: true })}
                aria-invalid={Boolean(e.tableFrom)}
              />
            </Field>
            <Field label="Do stola" htmlFor="as-to" error={e.tableTo?.message}>
              <Input
                id="as-to"
                type="number"
                inputMode="numeric"
                min={1}
                max={999}
                {...form.register("tableTo", { valueAsNumber: true })}
                aria-invalid={Boolean(e.tableTo)}
              />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">
            Za jedan sto upišite isti broj u oba polja.
            {free.length > 0 ? ` Slobodni u ovoj smjeni: ${describeTableNumbers(free)}.` : ""}
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Odustani
            </Button>
            <Button type="submit" disabled={mutate.isPending}>
              {mutate.isPending ? "Čuvam…" : assignment ? "Sačuvaj" : "Dodijeli"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
