"use client";

import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/feedback";
import { Field } from "@/components/manager/menu-editor";
import { useManagerMutation } from "@/components/manager/use-manager-mutation";
import { api } from "@/lib/api-client";
import { minorToInput, parseMoneyInput } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { ADMIN_KEYS, type PlatformSettingsData } from "./types";

const schema = z.object({
  platformName: z.string().trim().min(2, "Najmanje 2 znaka.").max(60),
  supportEmail: z.union([z.string().trim().email("Neispravan email."), z.literal("")]),
  defaultPrice: z.string().refine((v) => {
    const m = parseMoneyInput(v);
    return m !== null && m <= 1_000_000;
  }, "Unesite iznos, npr. 49,00."),
  defaultTrialDays: z.coerce.number<string>().int("Cijeli broj.").min(0, "Od 0 do 365.").max(365, "Od 0 do 365."),
});
type FormIn = z.input<typeof schema>;
type FormOut = z.output<typeof schema>;

export function PlatformSettingsView() {
  const q = useQuery({
    queryKey: ADMIN_KEYS.settings,
    queryFn: () => api<PlatformSettingsData>("/api/admin/settings"),
  });
  return (
    <>
      <PageHeader title="Postavke platforme" description="Zadane vrijednosti za nove objekte i kontakt podrške." />
      {q.data ? <SettingsForm data={q.data} /> : <Skeleton className="h-80 max-w-3xl rounded-xl" />}
    </>
  );
}

function SettingsForm({ data }: { data: PlatformSettingsData }) {
  const mutate = useManagerMutation([ADMIN_KEYS.settings]);
  const f = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: {
      platformName: data.platformName,
      supportEmail: data.supportEmail ?? "",
      defaultPrice: minorToInput(data.defaultMonthlyPriceMinor),
      defaultTrialDays: String(data.defaultTrialDays),
    },
  });
  const e = f.formState.errors;
  const submit = f.handleSubmit((v) =>
    mutate.mutate(
      {
        url: "/api/admin/settings",
        method: "PUT",
        body: {
          platformName: v.platformName,
          supportEmail: v.supportEmail,
          defaultMonthlyPriceMinor: parseMoneyInput(v.defaultPrice)!,
          defaultTrialDays: v.defaultTrialDays,
        },
        success: "Postavke platforme su sačuvane",
      },
      { onSuccess: () => f.reset(f.getValues()) },
    ),
  );

  return (
    <form onSubmit={submit} noValidate className="max-w-3xl space-y-6">
      <section className="rounded-xl border bg-card p-4 sm:p-6">
        <h2 className="font-semibold">Platforma</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Menadžeri vide naziv i email podrške u svojim postavkama, uz module i pretplatu.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Naziv platforme" htmlFor="p-name" error={e.platformName?.message}>
            <Input id="p-name" {...f.register("platformName")} />
          </Field>
          <Field label="Email podrške" htmlFor="p-email" error={e.supportEmail?.message}>
            <Input id="p-email" type="email" {...f.register("supportEmail")} placeholder="podrska@primjer.ba" />
          </Field>
        </div>
      </section>

      <section className="rounded-xl border bg-card p-4 sm:p-6">
        <h2 className="font-semibold">Novi objekti</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Predlažu se pri registraciji novog objekta. Postojeće pretplate se ne mijenjaju.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mjesečna cijena (KM)" htmlFor="p-price" error={e.defaultPrice?.message}>
            <Input id="p-price" inputMode="decimal" {...f.register("defaultPrice")} />
          </Field>
          <Field label="Probni period (dana)" htmlFor="p-trial" error={e.defaultTrialDays?.message}>
            <Input id="p-trial" inputMode="numeric" {...f.register("defaultTrialDays")} />
          </Field>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="mr-auto text-xs text-muted-foreground">Zadnja izmjena {formatDateTime(data.updatedAt)}</span>
        <Button type="button" variant="outline" disabled={!f.formState.isDirty} onClick={() => f.reset()}>
          Poništi
        </Button>
        <Button type="submit" disabled={mutate.isPending || !f.formState.isDirty}>
          {mutate.isPending ? "Čuvam…" : "Sačuvaj postavke"}
        </Button>
      </div>
    </form>
  );
}
