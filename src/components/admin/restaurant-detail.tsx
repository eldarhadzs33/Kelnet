"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Check,
  ChevronLeft,
  Clock3,
  ExternalLink,
  History,
  Lock,
  PauseCircle,
  PlayCircle,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Confirm } from "@/components/shared/confirm";
import { DateField } from "@/components/shared/date-field";
import { EmptyState } from "@/components/shared/feedback";
import { useNow } from "@/components/shared/elapsed";
import { Field } from "@/components/manager/menu-editor";
import { ImageUpload } from "@/components/manager/image-upload";
import { useManagerMutation } from "@/components/manager/use-manager-mutation";
import { api, fieldErrors } from "@/lib/api-client";
import { auditActionLabel, MODULE_LABEL, ROLE_LABEL, SUBSCRIPTION_STATUS_LABEL } from "@/lib/labels";
import { formatMoney, minorToInput, parseMoneyInput } from "@/lib/money";
import { businessDayKey, formatDate, formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ModuleType, SubscriptionStatus, UserRole } from "@/generated/prisma/enums";
import { RestaurantMark, RestaurantStatusPill, SubscriptionPill } from "./pills";
import { expiryText } from "./format";
import { ADMIN_KEYS, type AdminRestaurantDetail } from "./types";

type Detail = AdminRestaurantDetail;
type Restaurant = Detail["restaurant"];

export function RestaurantDetail({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ADMIN_KEYS.restaurant(id),
    queryFn: () => api<Detail>(`/api/admin/restaurants/${id}`),
  });
  const now = useNow(60_000);
  const d = q.data;

  if (q.isError && !d) {
    return (
      <EmptyState
        icon={History}
        title="Objekat nije pronađen"
        description="Možda je adresa pogrešna. Vratite se na listu objekata."
        action={
          <Button asChild variant="outline">
            <Link href="/admin/restaurants">Svi objekti</Link>
          </Button>
        }
      />
    );
  }
  if (!d) {
    return (
      <div className="space-y-4" aria-busy>
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  const r = d.restaurant;
  const settings = r.settings;
  return (
    <>
      <div className="space-y-4">
        <Link
          href="/admin/restaurants"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Svi objekti
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <RestaurantMark
              name={r.name}
              color={settings?.primaryColor ?? "#047857"}
              logoUrl={settings?.logoUrl ?? null}
              size="lg"
            />
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight">{r.name}</h1>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <RestaurantStatusPill status={r.status} />
                {r.subscription ? <SubscriptionPill status={r.subscription.status} /> : null}
                <span>
                  {[r.businessType, r.city].filter(Boolean).join(", ")}
                  {r.businessType || r.city ? ". " : ""}Registrovan {formatDate(r.createdAt)}.
                </span>
              </div>
            </div>
          </div>
          <Button asChild variant="outline">
            <a href={`/r/${r.slug}/menu`} target="_blank" rel="noopener">
              <ExternalLink />
              Otvori meni za goste
            </a>
          </Button>
        </div>
      </div>

      <section aria-label="Aktivnost objekta" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Narudžbe, 30 dana" value={d.activity.orders30d.toLocaleString("bs-BA")} />
        <Stat label="Prihod objekta, 30 dana" value={formatMoney(d.activity.revenue30dMinor)} />
        <Stat label="Otvoreni stolovi sada" value={String(d.activity.openSessions)} />
        <Stat
          label="Zadnja narudžba"
          value={d.activity.lastOrderAt ? formatDateTime(d.activity.lastOrderAt) : "Još nema"}
          small
        />
      </section>

      <Tabs defaultValue="info" className="gap-4">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="info">Podaci i izgled</TabsTrigger>
          <TabsTrigger value="modules">Moduli</TabsTrigger>
          <TabsTrigger value="subscription">Pretplata</TabsTrigger>
          <TabsTrigger value="activity">Aktivnost</TabsTrigger>
        </TabsList>
        <TabsContent value="info" className="space-y-4">
          <InfoForm restaurant={r} />
          <StatusCard restaurant={r} />
        </TabsContent>
        <TabsContent value="modules">
          <ModulesCard id={r.id} modules={d.modules} />
        </TabsContent>
        <TabsContent value="subscription">
          <SubscriptionForm id={r.id} subscription={r.subscription} now={now} />
        </TabsContent>
        <TabsContent value="activity">
          <AuditList logs={d.auditLogs} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Stat({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("num mt-1 font-semibold tracking-tight", small ? "text-base" : "text-2xl")}>{value}</p>
    </div>
  );
}

function Card({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border bg-card p-4 sm:p-6", className)}>
      <div className="mb-4">
        <h2 className="font-semibold">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

// ─── Info & branding ─────────────────────────────────────────────────────────

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Format #RRGGBB.");
const infoSchema = z.object({
  name: z.string().trim().min(2, "Naziv je obavezan.").max(80),
  slug: z
    .string()
    .trim()
    .min(3, "Najmanje 3 znaka.")
    .max(40)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Samo mala slova, brojevi i crtice."),
  businessType: z.string().trim().max(60),
  city: z.string().trim().max(60),
  primaryColor: hex,
  accentColor: hex,
  logoUrl: z.string().nullable(),
});
type InfoValues = z.infer<typeof infoSchema>;

function infoBody(r: Restaurant, v: InfoValues, status: string) {
  return {
    name: v.name,
    slug: v.slug,
    businessType: v.businessType || null,
    city: v.city || null,
    status,
    primaryColor: v.primaryColor,
    accentColor: v.accentColor,
    logoUrl: v.logoUrl,
  };
}

function infoDefaults(r: Restaurant): InfoValues {
  return {
    name: r.name,
    slug: r.slug,
    businessType: r.businessType ?? "",
    city: r.city ?? "",
    primaryColor: r.settings?.primaryColor ?? "#047857",
    accentColor: r.settings?.accentColor ?? "#d97706",
    logoUrl: r.settings?.logoUrl ?? null,
  };
}

function InfoForm({ restaurant: r }: { restaurant: Restaurant }) {
  const mutate = useManagerMutation([ADMIN_KEYS.all]);
  const f = useForm<InfoValues>({ resolver: zodResolver(infoSchema), defaultValues: infoDefaults(r) });
  const e = f.formState.errors;
  const slug = useWatch({ control: f.control, name: "slug" });

  useEffect(() => {
    if (!mutate.error) return;
    for (const [k, message] of Object.entries(fieldErrors(mutate.error))) {
      if (k in infoSchema.shape) f.setError(k as keyof InfoValues, { message });
    }
  }, [mutate.error, f]);

  const submit = f.handleSubmit((v) =>
    mutate.mutate(
      {
        url: `/api/admin/restaurants/${r.id}`,
        method: "PUT",
        body: infoBody(r, v, r.status),
        success: "Podaci su sačuvani",
      },
      { onSuccess: () => f.reset(v) },
    ),
  );

  return (
    <Card title="Podaci i izgled" description="Naziv, adresa menija i boje koje gosti vide.">
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
          <Controller
            control={f.control}
            name="logoUrl"
            render={({ field }) => (
              <ImageUpload
                value={field.value}
                onChange={(url) => field.onChange(url)}
                endpoint={`/api/admin/restaurants/${r.id}/logo`}
                aspect="aspect-square"
                label="Logo"
                contain
              />
            )}
          />
          <div className="grid content-start gap-4 sm:grid-cols-2">
            <Field label="Naziv" htmlFor="r-name" error={e.name?.message}>
              <Input id="r-name" {...f.register("name")} />
            </Field>
            <Field
              label="Adresa menija (slug)"
              htmlFor="r-slug"
              error={e.slug?.message}
              hint={
                slug !== r.slug
                  ? "Pažnja: odštampani QR kodovi sadrže stari slug i prestaju raditi."
                  : `Gosti otvaraju /r/${r.slug}`
              }
            >
              <Input id="r-slug" className="font-mono" {...f.register("slug")} />
            </Field>
            <Field label="Vrsta objekta" htmlFor="r-type">
              <Input id="r-type" {...f.register("businessType")} />
            </Field>
            <Field label="Grad" htmlFor="r-city">
              <Input id="r-city" {...f.register("city")} />
            </Field>
            <ColorInput
              label="Glavna boja"
              id="r-primary"
              error={e.primaryColor?.message}
              form={f}
              name="primaryColor"
            />
            <ColorInput label="Akcent" id="r-accent" error={e.accentColor?.message} form={f} name="accentColor" />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={!f.formState.isDirty} onClick={() => f.reset()}>
            Poništi
          </Button>
          <Button type="submit" disabled={mutate.isPending || !f.formState.isDirty}>
            {mutate.isPending ? "Čuvam…" : "Sačuvaj"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ColorInput({
  label,
  id,
  error,
  form,
  name,
}: {
  label: string;
  id: string;
  error?: string;
  form: ReturnType<typeof useForm<InfoValues>>;
  name: "primaryColor" | "accentColor";
}) {
  const value = useWatch({ control: form.control, name });
  return (
    <Field label={label} htmlFor={id} error={error}>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={`${label}, birač boje`}
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"}
          onChange={(ev) => form.setValue(name, ev.target.value, { shouldDirty: true, shouldValidate: true })}
          className="h-9 w-12 cursor-pointer rounded-md border bg-transparent p-1"
        />
        <Input id={id} className="font-mono" {...form.register(name)} />
      </div>
    </Field>
  );
}

function StatusCard({ restaurant: r }: { restaurant: Restaurant }) {
  const mutate = useManagerMutation([ADMIN_KEYS.all]);
  const active = r.status === "ACTIVE";
  const next = active ? "INACTIVE" : "ACTIVE";
  return (
    <Card
      title="Status objekta"
      description={
        active
          ? "Objekat je aktivan: gosti naručuju, osoblje radi normalno."
          : "Objekat je deaktiviran: meni za goste je zatvoren, a osoblje se ne može prijaviti."
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 text-sm">
          <p className="font-medium">Menadžeri</p>
          {r.managers.length === 0 ? (
            <p className="text-muted-foreground">Nema menadžera.</p>
          ) : (
            <ul className="space-y-1">
              {r.managers.map((m) => (
                <li key={m.email} className="flex items-center gap-2 text-muted-foreground">
                  <UserRound className="size-4" aria-hidden />
                  <span className="text-foreground">{m.name}</span>
                  <span>{m.email}</span>
                  {!m.active ? <span className="text-xs">(deaktiviran)</span> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
        <Confirm
          destructive={active}
          title={active ? `Deaktivirati ${r.name}?` : `Aktivirati ${r.name}?`}
          description={
            active
              ? "Gosti više neće moći otvoriti meni niti naručiti, a osoblje se odmah odjavljuje. Podaci ostaju sačuvani i objekat se može ponovo aktivirati."
              : "Gosti ponovo mogu naručivati, a osoblje se može prijaviti."
          }
          confirmLabel={active ? "Deaktiviraj" : "Aktiviraj"}
          onConfirm={() =>
            mutate.mutate({
              url: `/api/admin/restaurants/${r.id}`,
              method: "PUT",
              body: infoBody(r, infoDefaults(r), next),
              success: active ? `${r.name} je deaktiviran` : `${r.name} je ponovo aktivan`,
            })
          }
          trigger={
            <Button variant={active ? "outline" : "default"} disabled={mutate.isPending}>
              {active ? <PauseCircle /> : <PlayCircle />}
              {active ? "Deaktiviraj objekat" : "Aktiviraj objekat"}
            </Button>
          }
        />
      </div>
    </Card>
  );
}

// ─── Modules ────────────────────────────────────────────────────────────────

function ModulesCard({ id, modules }: { id: string; modules: Detail["modules"] }) {
  const mutate = useManagerMutation([ADMIN_KEYS.all]);
  const [pending, setPending] = useState<string | null>(null);
  const implemented = modules.filter((m) => m.implemented);
  const planned = modules.filter((m) => !m.implemented);

  const toggle = (module: string, enabled: boolean) => {
    setPending(module);
    mutate.mutate(
      {
        url: `/api/admin/restaurants/${id}/modules`,
        body: { module, enabled },
        success: `${MODULE_LABEL[module as ModuleType].name}: ${enabled ? "uključeno" : "isključeno"}`,
      },
      { onSettled: () => setPending(null) },
    );
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Card
        title="Dostupni moduli"
        description="Promjena važi odmah. Kada je ekran isključen, njegove stavke preuzima konobar."
      >
        <ul className="divide-y rounded-lg border">
          {implemented.map((m) => {
            const label = MODULE_LABEL[m.module as ModuleType];
            return (
              <li key={m.module}>
                <label className="flex items-center gap-4 p-4">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{label.name}</span>
                    <span className="block text-sm text-muted-foreground">{label.description}</span>
                  </span>
                  <span
                    className={cn(
                      "hidden items-center gap-1 text-xs sm:flex",
                      m.enabled ? "font-medium text-[var(--status-free)]" : "text-muted-foreground",
                    )}
                  >
                    {m.enabled ? <Check className="size-3.5" aria-hidden /> : <Lock className="size-3.5" aria-hidden />}
                    {m.enabled ? "Uključeno" : "Isključeno"}
                  </span>
                  <Switch
                    checked={m.enabled}
                    disabled={pending === m.module}
                    onCheckedChange={(v) => toggle(m.module, v)}
                    aria-label={label.name}
                  />
                </label>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="U planu" description="Moduli koji još nisu dostupni. Ne mogu se uključiti.">
        <ul className="space-y-2">
          {planned.map((m) => {
            const label = MODULE_LABEL[m.module as ModuleType];
            return (
              <li key={m.module} className="flex items-start gap-3 rounded-lg bg-muted/60 p-3">
                <Clock3 className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{label.name}</span>
                  <span className="block text-xs text-muted-foreground">{label.description}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

// ─── Subscription ───────────────────────────────────────────────────────────

const SUB_STATUSES = ["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED", "EXPIRED"] as const;
const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Odaberite datum.");
const subSchema = z
  .object({
    status: z.enum(SUB_STATUSES),
    price: z.string().refine((v) => {
      const m = parseMoneyInput(v);
      return m !== null && m <= 1_000_000;
    }, "Unesite iznos, npr. 49,00."),
    startDate: dayKey,
    expiresAt: dayKey,
    trialEndsAt: z.union([dayKey, z.literal("")]),
    notes: z.string().max(1000),
  })
  .refine((v) => v.expiresAt > v.startDate, { path: ["expiresAt"], message: "Mora biti nakon početka." });
type SubValues = z.infer<typeof subSchema>;

function SubscriptionForm({
  id,
  subscription: s,
  now,
}: {
  id: string;
  subscription: Restaurant["subscription"];
  now: Date;
}) {
  const mutate = useManagerMutation([ADMIN_KEYS.all]);
  const f = useForm<SubValues>({
    resolver: zodResolver(subSchema),
    defaultValues: {
      status: (s?.status as SubscriptionStatus) ?? "TRIAL",
      price: minorToInput(s?.monthlyPriceMinor ?? 4900),
      startDate: s ? businessDayKey(s.startDate) : businessDayKey(now),
      expiresAt: s ? businessDayKey(s.expiresAt) : "",
      trialEndsAt: s?.trialEndsAt ? businessDayKey(s.trialEndsAt) : "",
      notes: s?.notes ?? "",
    },
  });
  const e = f.formState.errors;
  const startDate = useWatch({ control: f.control, name: "startDate" });
  const submit = f.handleSubmit((v) =>
    mutate.mutate(
      {
        url: `/api/admin/restaurants/${id}/subscription`,
        method: "PUT",
        body: {
          status: v.status,
          monthlyPriceMinor: parseMoneyInput(v.price)!,
          startDate: v.startDate,
          expiresAt: v.expiresAt,
          trialEndsAt: v.trialEndsAt || null,
          notes: v.notes || null,
        },
        success: "Pretplata je sačuvana",
      },
      { onSuccess: () => f.reset(v) },
    ),
  );

  return (
    <Card
      title="Pretplata"
      description={
        s ? (
          <span suppressHydrationWarning>
            {SUBSCRIPTION_STATUS_LABEL[s.status as SubscriptionStatus]}, {formatMoney(s.monthlyPriceMinor)} mjesečno,{" "}
            {expiryText(s.expiresAt, now)} ({formatDate(s.expiresAt)}).
          </span>
        ) : (
          "Objekat još nema pretplatu."
        )
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Status" htmlFor="s-status">
            <Controller
              control={f.control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="s-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUB_STATUSES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {SUBSCRIPTION_STATUS_LABEL[st]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field label="Mjesečna cijena (KM)" htmlFor="s-price" error={e.price?.message}>
            <Input id="s-price" inputMode="decimal" {...f.register("price")} />
          </Field>
          <div className="hidden lg:block" />
          <Field label="Početak" htmlFor="s-start" error={e.startDate?.message}>
            <Controller
              control={f.control}
              name="startDate"
              render={({ field }) => (
                <DateField
                  id="s-start"
                  value={field.value}
                  onChange={field.onChange}
                  clearable={false}
                  className="w-full"
                />
              )}
            />
          </Field>
          <Field label="Važi do" htmlFor="s-exp" error={e.expiresAt?.message}>
            <Controller
              control={f.control}
              name="expiresAt"
              render={({ field }) => (
                <DateField
                  id="s-exp"
                  value={field.value}
                  onChange={field.onChange}
                  clearable={false}
                  min={startDate}
                  invalid={Boolean(e.expiresAt)}
                  className="w-full"
                />
              )}
            />
          </Field>
          <Field label="Kraj probnog perioda" htmlFor="s-trial" hint="Prazno ako nema probnog perioda.">
            <Controller
              control={f.control}
              name="trialEndsAt"
              render={({ field }) => (
                <DateField
                  id="s-trial"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Nema"
                  className="w-full"
                />
              )}
            />
          </Field>
        </div>
        <Field label="Interne bilješke" htmlFor="s-notes" hint="Vidi samo administrator platforme.">
          <Textarea id="s-notes" rows={3} {...f.register("notes")} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={!f.formState.isDirty} onClick={() => f.reset()}>
            Poništi
          </Button>
          <Button type="submit" disabled={mutate.isPending || !f.formState.isDirty}>
            {mutate.isPending ? "Čuvam…" : "Sačuvaj pretplatu"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

// ─── Audit log ──────────────────────────────────────────────────────────────

function auditDetail(action: string, metadata: unknown): string | null {
  const m = (metadata ?? {}) as Record<string, unknown>;
  if (action.startsWith("module.") && typeof m.module === "string") {
    return MODULE_LABEL[m.module as ModuleType]?.name ?? m.module;
  }
  if (action === "subscription.update" && typeof m.status === "string") {
    const price = typeof m.monthlyPriceMinor === "number" ? `, ${formatMoney(m.monthlyPriceMinor)}` : "";
    return `${SUBSCRIPTION_STATUS_LABEL[m.status as SubscriptionStatus] ?? m.status}${price}`;
  }
  if (action === "product.price_change" && typeof m.name === "string") {
    const from = typeof m.from === "number" ? formatMoney(m.from) : null;
    const to = typeof m.to === "number" ? formatMoney(m.to) : null;
    return from && to ? `${m.name}: ${from} na ${to}` : m.name;
  }
  if (typeof m.email === "string" && typeof m.role === "string") {
    return `${m.email}, ${ROLE_LABEL[m.role as UserRole] ?? m.role}`;
  }
  for (const key of ["name", "productName", "email", "manager", "reason"]) {
    if (typeof m[key] === "string" && m[key]) return m[key] as string;
  }
  if (typeof m.tableNumber === "number") return `Sto ${m.tableNumber}`;
  if (typeof m.orderNumber === "number") return `Narudžba #${m.orderNumber}`;
  return null;
}

function AuditList({ logs }: { logs: Detail["auditLogs"] }) {
  if (logs.length === 0) {
    return (
      <Card title="Aktivnost">
        <EmptyState
          icon={History}
          title="Još nema zabilježenih radnji"
          description="Ovdje se bilježe važne izmjene osoblja i administratora."
        />
      </Card>
    );
  }
  return (
    <Card
      title="Aktivnost"
      description="Zadnjih 25 važnih radnji u objektu: izmjene menija, cijena, osoblja, odbijene narudžbe i naplate."
    >
      <ol className="divide-y">
        {logs.map((l) => {
          const detail = auditDetail(l.action, l.metadata);
          return (
            <li key={l.id} className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr_auto] sm:items-baseline sm:gap-4">
              <time className="num text-sm text-muted-foreground" dateTime={l.createdAt}>
                {formatDateTime(l.createdAt)}
              </time>
              <span className="min-w-0 text-sm">
                <span className="font-medium">{auditActionLabel(l.action)}</span>
                {detail ? <span className="text-muted-foreground">: {detail}</span> : null}
              </span>
              <span className="text-sm text-muted-foreground">{l.actor}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
