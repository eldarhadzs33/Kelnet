import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/shared/brand";
import { LoginForm } from "@/components/shared/login-form";
import { getAuthContext, homeFor } from "@/server/authorization/context";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, isDemoMode } from "@/lib/demo";

export const metadata: Metadata = { title: "Prijava" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const ctx = await getAuthContext();
  const { next, as } = await searchParams;
  const demo = isDemoMode();
  // Demo links from the landing page (?as=email) prefill that account – development/demo mode only.
  const preset = demo && typeof as === "string" ? DEMO_ACCOUNTS.find((a) => a.email === as) : undefined;
  if (ctx && (!preset || preset.email === ctx.email)) redirect(homeFor(ctx));

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-ink p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <Brand inverted />
        <div className="relative max-w-md space-y-6">
          <h1 className="text-4xl leading-tight font-semibold">
            Narudžba ide od stola do kuhinje i šanka, a vi samo potvrdite.
          </h1>
          <p className="text-white/70">
            Jedan nalog za konobare, kuhinju, šank i menadžment. Sve promjene vide se odmah na svim uređajima.
          </p>
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute right-[-40px] bottom-24 w-72 rotate-[-6deg] [--ticket-rail:#1b201e]"
        >
          <div className="ticket p-5 pt-6">
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold">Sto 7</span>
              <span className="num text-sm text-neutral-500">#1042, prije 4 min</span>
            </div>
            <ul className="mt-4 space-y-2 text-[15px]">
              <li className="flex justify-between">
                <span>2× Cappuccino</span>
                <span className="text-emerald-700">Spremno</span>
              </li>
              <li className="flex justify-between">
                <span>1× Cheeseburger</span>
                <span className="text-violet-700">U pripremi</span>
              </li>
              <li className="flex justify-between">
                <span>1× Limunada</span>
                <span className="text-emerald-700">Spremno</span>
              </li>
            </ul>
          </div>
        </div>
        <p className="text-sm text-white/50">Lokalni prototip. Podaci ostaju na vašem računaru.</p>
      </section>

      <section className="flex flex-col justify-center gap-8 px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm space-y-8">
          <div className="space-y-2">
            <Brand className="lg:hidden" />
            <h2 className="text-2xl font-semibold tracking-tight">Prijava za osoblje</h2>
            <p className="text-sm text-muted-foreground">
              Gosti ne trebaju nalog – dovoljno je skenirati QR kod na stolu.
            </p>
          </div>
          {ctx && preset ? (
            <p className="rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">
              U ovom pregledniku ste prijavljeni kao {ctx.name}. Prijava kao {preset.role.toLowerCase()} zamjenjuje tu
              prijavu. Za više uloga istovremeno koristite privatni prozor ili drugi preglednik.
            </p>
          ) : null}
          <LoginForm
            next={typeof next === "string" ? next : ""}
            demoAccounts={demo ? DEMO_ACCOUNTS.map((a) => ({ role: a.role, place: a.place, email: a.email })) : []}
            demoPassword={demo ? DEMO_PASSWORD : undefined}
            defaultEmail={preset?.email}
            defaultPassword={preset ? DEMO_PASSWORD : undefined}
          />
        </div>
      </section>
    </main>
  );
}
