"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ChefHat, RefreshCcw, Wine } from "lucide-react";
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
import { Field } from "@/components/manager/menu-editor";
import { useManagerMutation } from "@/components/manager/use-manager-mutation";
import { api, fieldErrors } from "@/lib/api-client";
import { minorToInput, parseMoneyInput } from "@/lib/money";
import { slugify } from "@/lib/slug";
import { ADMIN_KEYS, type PlatformSettingsData } from "./types";

const schema = z.object({
  name: z.string().trim().min(2, "Naziv je obavezan.").max(80),
  slug: z
    .string()
    .trim()
    .min(3, "Najmanje 3 znaka.")
    .max(40, "Najviše 40 znakova.")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Samo mala slova, brojevi i crtice."),
  businessType: z.string().trim().max(60),
  city: z.string().trim().max(60),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Format #RRGGBB."),
  kitchenEnabled: z.boolean(),
  barEnabled: z.boolean(),
  monthlyPrice: z.string().refine((v) => {
    const m = parseMoneyInput(v);
    return m !== null && m <= 1_000_000;
  }, "Unesite iznos, npr. 49,00."),
  trialDays: z.coerce.number<string>().int("Cijeli broj.").min(0, "Od 0 do 365.").max(365, "Od 0 do 365."),
  managerName: z.string().trim().min(2, "Ime je obavezno.").max(80),
  managerEmail: z.string().trim().toLowerCase().email("Neispravan email."),
  managerPassword: z.string().min(8, "Najmanje 8 znakova.").max(100),
});
type FormIn = z.input<typeof schema>;
type FormOut = z.output<typeof schema>;

const SERVER_FIELD: Record<string, keyof FormIn> = {
  name: "name",
  slug: "slug",
  city: "city",
  businessType: "businessType",
  primaryColor: "primaryColor",
  monthlyPriceMinor: "monthlyPrice",
  trialDays: "trialDays",
};

/** Readable temporary password: no look-alike characters. crypto.getRandomValues works on plain-HTTP LAN too. */
function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export function CreateRestaurantDialog({ onClose }: { onClose: () => void }) {
  const settings = useQuery({
    queryKey: ADMIN_KEYS.settings,
    queryFn: () => api<PlatformSettingsData>("/api/admin/settings"),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Novi objekat</DialogTitle>
          <DialogDescription>
            Objekat dobija meni bez proizvoda, osnovne postavke i nalog menadžera koji dalje uređuje meni i stolove.
          </DialogDescription>
        </DialogHeader>
        {settings.data ? (
          <CreateForm defaults={settings.data} onClose={onClose} />
        ) : (
          <div className="space-y-3">
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-40" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CreateForm({ defaults, onClose }: { defaults: PlatformSettingsData; onClose: () => void }) {
  const router = useRouter();
  const mutate = useManagerMutation<{ id: string; slug: string }>([ADMIN_KEYS.all]);
  const [slugTouched, setSlugTouched] = useState(false);
  const f = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      slug: "",
      businessType: "",
      city: "",
      primaryColor: "#047857",
      kitchenEnabled: false,
      barEnabled: false,
      monthlyPrice: minorToInput(defaults.defaultMonthlyPriceMinor),
      trialDays: String(defaults.defaultTrialDays),
      managerName: "",
      managerEmail: "",
      managerPassword: generatePassword(),
    },
  });
  const e = f.formState.errors;
  const slug = useWatch({ control: f.control, name: "slug" });
  const color = useWatch({ control: f.control, name: "primaryColor" });

  useEffect(() => {
    if (!mutate.error) return;
    for (const [k, message] of Object.entries(fieldErrors(mutate.error))) {
      const field = SERVER_FIELD[k];
      if (field) f.setError(field, { message });
    }
  }, [mutate.error, f]);

  const nameField = f.register("name");
  const slugField = f.register("slug");

  const submit = f.handleSubmit((v) =>
    mutate.mutate(
      {
        url: "/api/admin/restaurants",
        body: {
          name: v.name,
          slug: v.slug,
          businessType: v.businessType || null,
          city: v.city || null,
          primaryColor: v.primaryColor,
          kitchenEnabled: v.kitchenEnabled,
          barEnabled: v.barEnabled,
          monthlyPriceMinor: parseMoneyInput(v.monthlyPrice)!,
          trialDays: v.trialDays,
          manager: { name: v.managerName, email: v.managerEmail, password: v.managerPassword },
        },
        success: `${v.name} je registrovan`,
      },
      {
        onSuccess: (r) => {
          onClose();
          router.push(`/admin/restaurants/${r.id}`);
        },
      },
    ),
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <fieldset className="space-y-4">
        <legend className="mb-3 text-sm font-semibold">Objekat</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Naziv" htmlFor="c-name" error={e.name?.message}>
            <Input
              id="c-name"
              autoFocus
              {...nameField}
              onChange={(ev) => {
                void nameField.onChange(ev);
                if (!slugTouched)
                  f.setValue("slug", slugify(ev.target.value, 40), { shouldValidate: f.formState.isSubmitted });
              }}
            />
          </Field>
          <Field
            label="Adresa menija (slug)"
            htmlFor="c-slug"
            error={e.slug?.message}
            hint={`Gosti otvaraju /r/${slug || "naziv-objekta"}`}
          >
            <Input
              id="c-slug"
              className="font-mono"
              {...slugField}
              onChange={(ev) => {
                setSlugTouched(true);
                void slugField.onChange(ev);
              }}
            />
          </Field>
          <Field label="Vrsta objekta" htmlFor="c-type" hint="npr. Kafić, Restoran, Lounge bar">
            <Input id="c-type" {...f.register("businessType")} />
          </Field>
          <Field label="Grad" htmlFor="c-city">
            <Input id="c-city" {...f.register("city")} />
          </Field>
          <Field label="Boja brenda" htmlFor="c-color" error={e.primaryColor?.message}>
            <div className="flex gap-2">
              <input
                type="color"
                aria-label="Boja brenda, birač boje"
                value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#047857"}
                onChange={(ev) => f.setValue("primaryColor", ev.target.value, { shouldDirty: true })}
                className="h-9 w-12 cursor-pointer rounded-md border bg-transparent p-1"
              />
              <Input id="c-color" className="font-mono" {...f.register("primaryColor")} />
            </div>
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <ScreenToggle
            control={f.control}
            name="kitchenEnabled"
            icon={ChefHat}
            title="Kuhinjski ekran"
            description="Jela idu u kuhinju na pripremu."
          />
          <ScreenToggle
            control={f.control}
            name="barEnabled"
            icon={Wine}
            title="Ekran za šank"
            description="Pića idu na šank na pripremu."
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Bez ovih ekrana sve narudžbe vodi konobar. Mogu se uključiti i kasnije.
        </p>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-3 text-sm font-semibold">Pretplata</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mjesečna cijena (KM)" htmlFor="c-price" error={e.monthlyPrice?.message}>
            <Input id="c-price" inputMode="decimal" {...f.register("monthlyPrice")} />
          </Field>
          <Field
            label="Probni period (dana)"
            htmlFor="c-trial"
            error={e.trialDays?.message}
            hint="0 znači da pretplata počinje odmah."
          >
            <Input id="c-trial" inputMode="numeric" {...f.register("trialDays")} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-3 text-sm font-semibold">Menadžer objekta</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ime i prezime" htmlFor="c-mname" error={e.managerName?.message}>
            <Input id="c-mname" autoComplete="off" {...f.register("managerName")} />
          </Field>
          <Field label="Email za prijavu" htmlFor="c-memail" error={e.managerEmail?.message}>
            <Input id="c-memail" type="email" autoComplete="off" {...f.register("managerEmail")} />
          </Field>
          <div className="sm:col-span-2">
            <Field
              label="Privremena lozinka"
              htmlFor="c-mpass"
              error={e.managerPassword?.message}
              hint="Zapišite je i predajte menadžeru. Kasnije je može promijeniti u Osoblju."
            >
              <div className="flex gap-2">
                <Input
                  id="c-mpass"
                  className="font-mono"
                  autoComplete="new-password"
                  {...f.register("managerPassword")}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => f.setValue("managerPassword", generatePassword(), { shouldValidate: true })}
                >
                  <RefreshCcw />
                  Nova
                </Button>
              </div>
            </Field>
          </div>
        </div>
      </fieldset>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Odustani
        </Button>
        <Button type="submit" disabled={mutate.isPending}>
          {mutate.isPending ? "Registrujem…" : "Registruj objekat"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ScreenToggle({
  control,
  name,
  icon: Icon,
  title,
  description,
}: {
  control: ReturnType<typeof useForm<FormIn, unknown, FormOut>>["control"];
  name: "kitchenEnabled" | "barEnabled";
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <label className="flex items-center gap-3 rounded-lg border p-3">
          <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{title}</span>
            <span className="block text-xs text-muted-foreground">{description}</span>
          </span>
          <Switch checked={field.value} onCheckedChange={field.onChange} />
        </label>
      )}
    />
  );
}
