import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { LogIn, QrCode } from "lucide-react";
import { Brand } from "@/components/shared/brand";
import { Button } from "@/components/ui/button";
import { TableTent } from "@/components/landing/table-tent";
import { DemoLaunchpad } from "@/components/landing/demo-launchpad";
import { getAuthContext, homeFor } from "@/server/authorization/context";
import { getDemoLaunchpad, type DemoLaunchpad as DemoData } from "@/server/services/demo.service";
import { DEMO_PASSWORD, isDemoMode } from "@/lib/demo";
import { ROLE_LABEL } from "@/lib/labels";

export const metadata: Metadata = {
  title: { absolute: "SmartOrder – QR naručivanje za kafiće i restorane" },
  description: "Gost naručuje s telefona, konobar potvrđuje, kuhinja i šank pripremaju. Sve uživo, na svim uređajima.",
};

const STEPS = [
  { title: "Gost skenira QR kod", body: "Meni se otvara u pregledniku telefona, bez aplikacije i prijave." },
  { title: "Konobar potvrđuje", body: "Nova narudžba stiže na njegov ekran s brojem stola i napomenama." },
  { title: "Kuhinja i šank pripremaju", body: "Jela idu u kuhinju, pića na šank. Svako vidi samo svoje." },
  { title: "Račun na stolu", body: "Gost traži račun i bira gotovinu ili karticu, konobar naplaćuje." },
];

export default async function LandingPage() {
  await connection(); // reads live data (free tables, session): render per request
  const demo = isDemoMode();
  const ctx = await getAuthContext();
  let data: DemoData | null = null;
  let dbError = false;
  if (demo) {
    try {
      data = await getDemoLaunchpad();
    } catch {
      dbError = true;
    }
  }
  const heroRestaurant = data?.restaurants[0];
  const heroTable = heroRestaurant?.freeTables[0];

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Brand />
        {ctx ? (
          <Button asChild variant="outline">
            <Link href={homeFor(ctx)}>
              Nastavi kao {ctx.name.split(" ")[0]} ({ROLE_LABEL[ctx.role].toLowerCase()})
            </Link>
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link href="/login">
              <LogIn />
              Prijava za osoblje
            </Link>
          </Button>
        )}
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-6 pb-16 sm:px-8 lg:grid-cols-[1.15fr_1fr] lg:pt-12 lg:pb-24">
          <div className="max-w-xl">
            <h1 className="text-[2.6rem] leading-[1.05] font-semibold tracking-[-0.03em] text-balance sm:text-6xl">
              Narudžbe stižu sa stola, gost ne čeka konobara.
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-pretty text-neutral-600">
              SmartOrder je QR meni i sistem narudžbi za kafiće i restorane. Gost naručuje s telefona, konobar
              potvrđuje, a kuhinja i šank vide samo ono što trebaju pripremiti. Promjene se vide odmah na svim
              uređajima.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {heroTable ? (
                <Button asChild size="xl">
                  <a href={heroTable.url} target="_blank" rel="noopener">
                    <QrCode />
                    Otvori meni kao gost
                  </a>
                </Button>
              ) : null}
              <Button asChild size="xl" variant={heroTable ? "outline" : "default"}>
                <Link href="/login">
                  <LogIn />
                  Prijava za osoblje
                </Link>
              </Button>
            </div>
            {heroTable ? (
              <p className="mt-4 text-sm text-neutral-500">
                Kartica sa QR kodom vodi na pravi sto {heroTable.number} u objektu {heroRestaurant?.name}. Skenirajte je
                telefonom.
              </p>
            ) : null}
          </div>

          <div className="lg:pl-6">
            <TableTent
              className="lg:rotate-[-2.5deg]"
              restaurant={heroRestaurant?.name ?? "Café Central"}
              color={heroRestaurant?.primaryColor ?? "#047857"}
              logoUrl={heroRestaurant?.logoUrl ?? "/logos/cafe-central.svg"}
              tableNumber={heroTable?.number ?? 5}
              qr={heroTable?.qr ?? null}
            />
          </div>
        </section>

        <section aria-labelledby="flow" className="border-y border-black/5 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
            <h2 id="flow" className="text-2xl font-semibold tracking-tight">
              Od stola do računa
            </h2>
            <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative">
                  <span className="num grid size-9 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-neutral-600">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {demo ? (
          <section aria-labelledby="demo" className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
            <div className="mb-8 max-w-2xl">
              <h2 id="demo" className="text-2xl font-semibold tracking-tight">
                Isprobajte na više uređaja
              </h2>
              <p className="mt-2 text-neutral-600">
                Telefon je gost, tablet konobar, laptop kuhinja ili šank. Ovaj dio stranice vidi se samo u razvojnom ili
                demo načinu rada.
              </p>
            </div>
            {dbError ? (
              <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm">
                Baza podataka nije dostupna. Pokrenite <code className="font-mono">docker compose up -d</code>, pa{" "}
                <code className="font-mono">npm run db:deploy</code> i{" "}
                <code className="font-mono">npm run db:seed</code>.
              </p>
            ) : data ? (
              <DemoLaunchpad data={data} password={DEMO_PASSWORD} />
            ) : null}
          </section>
        ) : null}
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-sm text-neutral-500 sm:px-8">
        <span>SmartOrder, prototip za lokalnu mrežu. Podaci ostaju na ovom računaru.</span>
        <Link href="/login" className="hover:text-ink">
          Prijava za osoblje
        </Link>
      </footer>
    </div>
  );
}
