"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Clock3, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/feedback";
import { TimeField24 } from "@/components/shared/time-field";
import { api, fieldErrors } from "@/lib/api-client";
import { formatMoney, minorToInput, parseMoneyInput } from "@/lib/money";
import { MODULE_LABEL, SUBSCRIPTION_STATUS_LABEL } from "@/lib/labels";
import { formatDate, TIME_24H, WEEKDAY_NAMES } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Jsonify } from "@/lib/jsonify";
import type { ModuleType, SubscriptionStatus } from "@/generated/prisma/enums";
import type { getRestaurantSettings } from "@/server/services/restaurant.service";
import { DEFAULT_OPENING_HOURS } from "@/features/restaurants/defaults";
import type { OpeningHours } from "@/features/restaurants/schemas";
import { Field } from "./menu-editor";
import { ImageUpload } from "./image-upload";
import { useManagerMutation } from "./use-manager-mutation";

type Settings = Jsonify<Awaited<ReturnType<typeof getRestaurantSettings>>>;
const KEY = ["manager", "settings"];

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Format #RRGGBB.");
const int = (min: number, max: number, msg: string) => z.coerce.number<string>().int(msg).min(min, msg).max(max, msg);

const form = z.object({
  name: z.string().trim().min(2, "Naziv je obavezan.").max(80),
  description: z.string().trim().max(300),
  logoUrl: z.string().nullable(),
  primaryColor: hex,
  accentColor: hex,
  address: z.string().trim().max(150),
  phone: z.string().trim().max(40),
  email: z.union([z.string().trim().email("Neispravan email.").max(120), z.literal("")]),
  currencyLabel: z.string().trim().min(1).max(5),
  hours: z.array(
    z.object({
      day: z.number(),
      open: z.string().regex(TIME_24H, "HH:MM"),
      close: z.string().regex(TIME_24H, "HH:MM"),
      closed: z.boolean(),
    }),
  ),
  orderingEnabled: z.boolean(),
  requireWaiterOpen: z.boolean(),
  requireTablePin: z.boolean(),
  customerSessionTtlMinutes: int(15, 1440, "Između 15 i 1440 minuta."),
  maxItemQuantity: int(1, 99, "Između 1 i 99."),
  maxOrderValue: z.string().refine((v) => {
    const m = parseMoneyInput(v);
    return m !== null && m >= 1000 && m <= 10_000_000;
  }, "Između 10 i 100.000 KM."),
  maxPendingOrdersPerSession: int(1, 20, "Između 1 i 20."),
  serviceRequestCooldownSeconds: int(0, 3600, "Između 0 i 3600 sekundi."),
});
type FormIn = z.input<typeof form>;
type FormOut = z.output<typeof form>;

export function SettingsView() {
  const q = useQuery({ queryKey: KEY, queryFn: () => api<Settings>("/api/manager/settings") });
  return (
    <>
      <PageHeader title="Postavke" description="Podaci o objektu, izgled menija za goste i pravila naručivanja." />
      {q.data ? <SettingsForm data={q.data} /> : <Skeleton className="h-[600px] rounded-xl" />}
    </>
  );
}

function toForm(d: Settings): FormIn {
  const s = d.settings;
  const hours = (
    Array.isArray(s.openingHours) ? (s.openingHours as unknown as OpeningHours) : DEFAULT_OPENING_HOURS
  ).slice();
  return {
    name: d.name,
    description: s.description ?? "",
    logoUrl: s.logoUrl,
    primaryColor: s.primaryColor,
    accentColor: s.accentColor,
    address: s.address ?? "",
    phone: s.phone ?? "",
    email: s.email ?? "",
    currencyLabel: s.currencyLabel,
    hours,
    orderingEnabled: s.orderingEnabled,
    requireWaiterOpen: s.requireWaiterOpen,
    requireTablePin: s.requireTablePin,
    customerSessionTtlMinutes: String(s.customerSessionTtlMinutes),
    maxItemQuantity: String(s.maxItemQuantity),
    maxOrderValue: minorToInput(s.maxOrderValueMinor),
    maxPendingOrdersPerSession: String(s.maxPendingOrdersPerSession),
    serviceRequestCooldownSeconds: String(s.serviceRequestCooldownSeconds),
  };
}

function SettingsForm({ data }: { data: Settings }) {
  const mutate = useManagerMutation([KEY]);
  const f = useForm<FormIn, unknown, FormOut>({ resolver: zodResolver(form), defaultValues: toForm(data) });
  const hours = useFieldArray({ control: f.control, name: "hours" });
  const e = f.formState.errors;

  useEffect(() => {
    if (!mutate.error) return;
    for (const [k, message] of Object.entries(fieldErrors(mutate.error))) {
      if (k in f.getValues()) f.setError(k as keyof FormIn, { message });
    }
  }, [mutate.error, f]);

  const submit = f.handleSubmit((v) =>
    mutate.mutate(
      {
        url: "/api/manager/settings",
        method: "PUT",
        body: {
          name: v.name,
          description: v.description || null,
          logoUrl: v.logoUrl,
          primaryColor: v.primaryColor,
          accentColor: v.accentColor,
          address: v.address || null,
          phone: v.phone || null,
          email: v.email || null,
          currencyLabel: v.currencyLabel,
          openingHours: v.hours,
          orderingEnabled: v.orderingEnabled,
          requireWaiterOpen: v.requireWaiterOpen,
          requireTablePin: v.requireTablePin,
          customerSessionTtlMinutes: v.customerSessionTtlMinutes,
          maxItemQuantity: v.maxItemQuantity,
          maxOrderValueMinor: parseMoneyInput(v.maxOrderValue)!,
          maxPendingOrdersPerSession: v.maxPendingOrdersPerSession,
          serviceRequestCooldownSeconds: v.serviceRequestCooldownSeconds,
        },
        success: "Postavke su sačuvane",
      },
      { onSuccess: () => f.reset(f.getValues()) },
    ),
  );

  const primary = useWatch({ control: f.control, name: "primaryColor" });
  const accent = useWatch({ control: f.control, name: "accentColor" });
  const name = useWatch({ control: f.control, name: "name" });
  const hourValues = useWatch({ control: f.control, name: "hours" });

  return (
    <form onSubmit={submit} noValidate className="space-y-6 pb-24">
      <Section title="Objekat" description="Prikazuje se gostima na vrhu menija.">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Naziv objekta" htmlFor="s-name" error={e.name?.message}>
            <Input id="s-name" {...f.register("name")} />
          </Field>
          <Field label="Adresa" htmlFor="s-address" error={e.address?.message}>
            <Input id="s-address" {...f.register("address")} />
          </Field>
          <Field label="Telefon" htmlFor="s-phone">
            <Input id="s-phone" type="tel" {...f.register("phone")} />
          </Field>
          <Field label="Email" htmlFor="s-email" error={e.email?.message}>
            <Input id="s-email" type="email" {...f.register("email")} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Kratki opis" htmlFor="s-desc" error={e.description?.message}>
              <Textarea id="s-desc" rows={2} {...f.register("description")} />
            </Field>
          </div>
        </div>
      </Section>

      <Section title="Izgled" description="Logo i boje koje gosti vide u meniju.">
        <div className="grid gap-6 md:grid-cols-[220px_1fr]">
          <Controller
            control={f.control}
            name="logoUrl"
            render={({ field }) => (
              <ImageUpload value={field.value} onChange={field.onChange} aspect="aspect-square" label="Logo" contain />
            )}
          />
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <ColorField
                label="Glavna boja"
                id="s-primary"
                error={e.primaryColor?.message}
                {...f.register("primaryColor")}
                value={primary}
                onPick={(v) => f.setValue("primaryColor", v, { shouldDirty: true })}
              />
              <ColorField
                label="Akcent"
                id="s-accent"
                error={e.accentColor?.message}
                {...f.register("accentColor")}
                value={accent}
                onPick={(v) => f.setValue("accentColor", v, { shouldDirty: true })}
              />
            </div>
            <div className="overflow-hidden rounded-xl border">
              <div
                className="px-4 py-5 text-white"
                style={{ backgroundColor: /^#[0-9a-f]{6}$/i.test(primary) ? primary : "#047857" }}
              >
                <p className="text-lg font-semibold">{name}</p>
                <p className="text-sm opacity-85">Pregled zaglavlja menija</p>
              </div>
              <div className="flex items-center gap-3 p-4">
                <span
                  className="h-9 rounded-full px-4 text-sm leading-9 font-medium text-white"
                  style={{ backgroundColor: primary }}
                >
                  Pregledaj korpu
                </span>
                <span className="text-sm font-semibold" style={{ color: accent }}>
                  Popularno
                </span>
              </div>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Radno vrijeme" description="Prikazuje se gostima. Zatvaranje 00:00 znači ponoć.">
        <ul className="divide-y rounded-lg border">
          {hours.fields.map((h, i) => {
            const closed = hourValues[i]?.closed ?? false;
            return (
              <li
                key={h.id}
                className="grid grid-cols-[7rem_1fr] items-center gap-3 px-3 py-2 sm:grid-cols-[9rem_auto_auto_1fr]"
              >
                <span className="text-sm font-medium">{WEEKDAY_NAMES[h.day]}</span>
                <div className="flex items-center gap-2 sm:contents">
                  <Controller
                    control={f.control}
                    name={`hours.${i}.open`}
                    render={({ field }) => (
                      <TimeField24
                        label={`${WEEKDAY_NAMES[h.day]} otvara`}
                        value={field.value}
                        onChange={field.onChange}
                        disabled={closed}
                        className="w-32"
                      />
                    )}
                  />
                  <Controller
                    control={f.control}
                    name={`hours.${i}.close`}
                    render={({ field }) => (
                      <TimeField24
                        label={`${WEEKDAY_NAMES[h.day]} zatvara`}
                        value={field.value}
                        onChange={field.onChange}
                        disabled={closed}
                        className="w-32"
                      />
                    )}
                  />
                </div>
                <Controller
                  control={f.control}
                  name={`hours.${i}.closed`}
                  render={({ field }) => (
                    <label className="col-span-2 flex items-center gap-2 justify-self-start text-sm sm:col-span-1 sm:justify-self-end">
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                      Zatvoreno
                    </label>
                  )}
                />
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Naručivanje" description="Kako gosti pristupaju stolu i koja ograničenja važe.">
        <div className="space-y-3">
          <ToggleRow
            control={f.control}
            name="orderingEnabled"
            title="QR naručivanje uključeno"
            description="Kada je isključeno, gosti mogu samo pregledati meni."
          />
          <ToggleRow
            control={f.control}
            name="requireWaiterOpen"
            title="Konobar otvara sto"
            description="Skeniranje QR koda ne otvara sto samo od sebe; konobar ga prvo otvara na svom ekranu."
          />
          <ToggleRow
            control={f.control}
            name="requireTablePin"
            title="PIN stola"
            description="Gost uz QR kod unosi četverocifreni PIN koji vidi konobar. Štiti od narudžbi s fotografisanog koda."
          />
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Trajanje sesije gosta (min)" htmlFor="s-ttl" error={e.customerSessionTtlMinutes?.message}>
            <Input id="s-ttl" inputMode="numeric" {...f.register("customerSessionTtlMinutes")} />
          </Field>
          <Field label="Najviše komada istog proizvoda" htmlFor="s-qty" error={e.maxItemQuantity?.message}>
            <Input id="s-qty" inputMode="numeric" {...f.register("maxItemQuantity")} />
          </Field>
          <Field label="Najveći iznos narudžbe (KM)" htmlFor="s-max" error={e.maxOrderValue?.message}>
            <Input id="s-max" inputMode="decimal" {...f.register("maxOrderValue")} />
          </Field>
          <Field label="Narudžbi na čekanju po gostu" htmlFor="s-pend" error={e.maxPendingOrdersPerSession?.message}>
            <Input id="s-pend" inputMode="numeric" {...f.register("maxPendingOrdersPerSession")} />
          </Field>
          <Field
            label="Razmak između poziva konobara (s)"
            htmlFor="s-cool"
            error={e.serviceRequestCooldownSeconds?.message}
          >
            <Input id="s-cool" inputMode="numeric" {...f.register("serviceRequestCooldownSeconds")} />
          </Field>
          <Field label="Oznaka valute" htmlFor="s-cur" error={e.currencyLabel?.message}>
            <Input id="s-cur" {...f.register("currencyLabel")} />
          </Field>
        </div>
      </Section>

      <Section
        title="Moduli i pretplata"
        description={
          <>
            Module i pretplatu mijenja administrator platforme {data.support.platformName}.
            {data.support.email ? (
              <>
                {" "}
                Za promjene pišite na{" "}
                <a
                  href={`mailto:${data.support.email}`}
                  className="font-medium text-foreground underline underline-offset-2"
                >
                  {data.support.email}
                </a>
                .
              </>
            ) : null}
          </>
        }
      >
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.modules.map((m) => (
            <li key={m.module} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
              <span>{MODULE_LABEL[m.module as ModuleType].name}</span>
              {!m.implemented ? (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock3 className="size-3.5" aria-hidden />
                  Planirano
                </span>
              ) : m.enabled ? (
                <span className="flex items-center gap-1 text-xs font-medium text-[var(--status-free)]">
                  <Check className="size-3.5" aria-hidden />
                  Uključeno
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Lock className="size-3.5" aria-hidden />
                  Isključeno
                </span>
              )}
            </li>
          ))}
        </ul>
        {data.subscription ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Pretplata: {SUBSCRIPTION_STATUS_LABEL[data.subscription.status as SubscriptionStatus].toLowerCase()},{" "}
            {formatMoney(data.subscription.monthlyPriceMinor)} mjesečno, važi do{" "}
            {formatDate(data.subscription.expiresAt)}.
          </p>
        ) : null}
      </Section>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur md:left-[var(--sidebar-width)] md:peer-data-[state=collapsed]:left-[var(--sidebar-width-icon)]">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-3 px-4 py-3 sm:px-6">
          {f.formState.isDirty ? (
            <span className="text-sm text-muted-foreground">Imate nesačuvane promjene.</span>
          ) : null}
          <Button type="button" variant="outline" disabled={!f.formState.isDirty} onClick={() => f.reset()}>
            Poništi
          </Button>
          <Button type="submit" disabled={mutate.isPending || !f.formState.isDirty}>
            {mutate.isPending ? "Čuvam…" : "Sačuvaj postavke"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-4 sm:p-6">
      <div className="mb-4">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function ToggleRow({
  control,
  name,
  title,
  description,
}: {
  control: ReturnType<typeof useForm<FormIn, unknown, FormOut>>["control"];
  name: "orderingEnabled" | "requireWaiterOpen" | "requireTablePin";
  title: string;
  description: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <label
          className={cn(
            "flex items-center justify-between gap-4 rounded-lg border p-3",
            field.value && "border-primary/40",
          )}
        >
          <span>
            <span className="text-sm font-medium">{title}</span>
            <span className="block text-sm text-muted-foreground">{description}</span>
          </span>
          <Switch checked={field.value} onCheckedChange={field.onChange} />
        </label>
      )}
    />
  );
}

function ColorField({
  label,
  id,
  error,
  value,
  onPick,
  ...rest
}: {
  label: string;
  id: string;
  error?: string;
  value: string;
  onPick: (v: string) => void;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} htmlFor={id} error={error}>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={`${label}, birač boje`}
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"}
          onChange={(ev) => onPick(ev.target.value)}
          className="h-9 w-12 cursor-pointer rounded-md border bg-transparent p-1"
        />
        <Input id={id} className="font-mono" {...rest} />
      </div>
    </Field>
  );
}
