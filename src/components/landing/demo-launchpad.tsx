"use client";

import { useState } from "react";
import {
  ChefHat,
  ConciergeBell,
  ExternalLink,
  LayoutDashboard,
  LogIn,
  ShieldCheck,
  TriangleAlert,
  Wine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { readableOn } from "@/lib/color";
import { cn } from "@/lib/utils";
import type { DemoLaunchpad as Data } from "@/server/services/demo.service";

const AREA_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  "/manager": LayoutDashboard,
  "/waiter": ConciergeBell,
  "/kitchen": ChefHat,
  "/bar": Wine,
  "/admin": ShieldCheck,
};

const AREA_HINT: Record<string, string> = {
  "/manager": "Pregled, meni, stolovi i QR kodovi",
  "/waiter": "Stolovi, nove narudžbe, računi",
  "/kitchen": "Jela na pripremi",
  "/bar": "Pića na pripremi",
  "/admin": "Objekti, moduli i pretplate",
};

const loginHref = (email: string, area: string) =>
  `/login?as=${encodeURIComponent(email)}&next=${encodeURIComponent(area)}`;

export function DemoLaunchpad({ data, password }: { data: Data; password: string }) {
  const [selected, setSelected] = useState(data.restaurants[0]?.id ?? "");
  const r = data.restaurants.find((x) => x.id === selected) ?? data.restaurants[0];
  const localhost = /localhost|127\.0\.0\.1/.test(data.baseUrl);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0 space-y-6">
        {data.restaurants.length > 1 ? (
          <div role="tablist" aria-label="Demo objekat" className="inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1">
            {data.restaurants.map((x) => (
              <button
                key={x.id}
                role="tab"
                type="button"
                aria-selected={x.id === r?.id}
                onClick={() => setSelected(x.id)}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  x.id === r?.id ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: x.primaryColor }} />
                {x.name}
              </button>
            ))}
          </div>
        ) : null}

        {r ? (
          <div className="space-y-6" role="tabpanel" aria-label={r.name}>
            <section>
              <h3 className="font-semibold">Gost: skenirajte sto telefonom</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {r.name}
                {r.city ? `, ${r.city}` : ""}. Prikazani su slobodni stolovi.{" "}
                {r.kitchen || r.bar
                  ? `Narudžbe idu konobaru, pa ${[r.kitchen && "kuhinji", r.bar && "šanku"].filter(Boolean).join(" i ")}.`
                  : "Ovdje nema kuhinjskog ekrana ni šanka: sve vodi konobar."}
              </p>
              {r.freeTables.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  Svi stolovi su trenutno zauzeti. Konobar može zatvoriti sto naplatom računa.
                </p>
              ) : (
                <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {r.freeTables.map((t) => (
                    <li key={t.number} className="flex flex-col overflow-hidden rounded-xl border bg-card">
                      <div
                        className="px-3 py-1.5 text-sm font-semibold"
                        style={{ backgroundColor: r.primaryColor, color: readableOn(r.primaryColor) }}
                      >
                        Sto {t.number}
                      </div>
                      <div className="bg-white p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG QR (data URL) */}
                        <img src={t.qr} alt={`QR kod, ${r.name}, sto ${t.number}`} className="aspect-square w-full" />
                      </div>
                      <a
                        href={t.url}
                        target="_blank"
                        rel="noopener"
                        className="flex items-center justify-center gap-1.5 border-t px-2 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <ExternalLink className="size-3.5" aria-hidden />
                        Otvori ovdje
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h3 className="font-semibold">Osoblje: otvorite ekrane na drugim uređajima</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Lozinka za sve demo naloge je <span className="num font-semibold text-foreground">{password}</span>.
                Jedan preglednik drži jednu prijavu, pa za više uloga na istom računaru koristite privatni prozor.
              </p>
              <ul className="mt-4 divide-y rounded-xl border bg-card">
                {r.accounts.map((a) => {
                  const Icon = AREA_ICON[a.area] ?? LayoutDashboard;
                  const disabled = (a.area === "/kitchen" && !r.kitchen) || (a.area === "/bar" && !r.bar);
                  return (
                    <li key={a.email} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                      <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{a.role}</span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {AREA_HINT[a.area]}. {a.email}
                        </span>
                      </span>
                      <Button asChild size="sm" variant={disabled ? "ghost" : "outline"}>
                        <a href={loginHref(a.email, a.area)} target="_blank" rel="noopener">
                          <LogIn />
                          Prijavi se
                        </a>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            Nema aktivnih objekata. Pokrenite <code className="font-mono">npm run db:seed</code>.
          </p>
        )}
      </div>

      <aside className="space-y-4">
        <section className="rounded-xl bg-ink p-5 text-white">
          <h3 className="font-semibold">Adresa za druge uređaje</h3>
          <p className="mt-1 text-sm text-white/70">
            Telefon i tablet moraju biti na istoj Wi-Fi mreži kao ovaj računar.
          </p>
          <p className="num mt-4 text-lg font-semibold break-all">{data.baseUrl}</p>
          <div className="mt-4 w-40 rounded-lg bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG QR (data URL) */}
            <img src={data.baseQr} alt={`QR kod za ${data.baseUrl}`} className="aspect-square w-full" />
          </div>
          <p className="mt-2 text-xs text-white/60">Skenirajte da otvorite ovu stranicu na telefonu.</p>
          {localhost ? (
            <p className="mt-4 flex gap-2 rounded-lg bg-amber/15 p-3 text-sm text-amber-100">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden />
              <span>
                APP_BASE_URL pokazuje na localhost, pa QR kodovi ne rade na drugim uređajima. Upišite IP adresu računara
                u <code className="font-mono">.env</code> (<code className="font-mono">npm run lan:ip</code>) i ponovo
                pokrenite server.
              </span>
            </p>
          ) : null}
        </section>
        {data.admin ? (
          <section className="rounded-xl border bg-card p-5">
            <h3 className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="size-4 text-muted-foreground" aria-hidden />
              Administrator platforme
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">{AREA_HINT["/admin"]}.</p>
            <p className="mt-2 truncate text-sm">{data.admin.email}</p>
            <Button asChild size="sm" variant="outline" className="mt-3">
              <a href={loginHref(data.admin.email, "/admin")} target="_blank" rel="noopener">
                <LogIn />
                Prijavi se
              </a>
            </Button>
          </section>
        ) : null}
      </aside>
    </div>
  );
}
