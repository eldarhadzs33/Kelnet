"use client";

import { useActionState, useRef } from "react";
import { Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginAction, type LoginState } from "@/features/auth/actions";

export function LoginForm({
  next,
  demoAccounts,
  demoPassword,
  defaultEmail,
  defaultPassword,
}: {
  next: string;
  demoAccounts: { role: string; place: string; email: string }[];
  demoPassword?: string;
  /** Prefill (demo links from the landing page). */
  defaultEmail?: string;
  defaultPassword?: string;
}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-8">
      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={next} />
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            defaultValue={state.email ?? defaultEmail}
            required
            className="h-11"
            aria-invalid={Boolean(state.error)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Lozinka</Label>
          <Input
            ref={passwordRef}
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            defaultValue={state.email ? undefined : defaultPassword}
            required
            className="h-11"
            aria-invalid={Boolean(state.error)}
          />
        </div>
        {state.error ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" size="xl" className="w-full" disabled={pending} autoFocus={Boolean(defaultPassword)}>
          {pending ? <Loader2 className="animate-spin" /> : <LogIn />}
          Prijavi se
        </Button>
      </form>

      {demoAccounts.length > 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed p-4">
          <div>
            <p className="text-sm font-medium">Demo nalozi (samo za razvoj)</p>
            <p className="text-xs text-muted-foreground">
              Lozinka za sve: <span className="num font-medium text-foreground">{demoPassword}</span>. Klik popunjava
              formu.
            </p>
          </div>
          <ul className="grid gap-1.5">
            {demoAccounts.map((a) => (
              <li key={a.email}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-muted"
                  onClick={() => {
                    if (emailRef.current) emailRef.current.value = a.email;
                    if (passwordRef.current && demoPassword) passwordRef.current.value = demoPassword;
                    passwordRef.current?.focus();
                  }}
                >
                  <span>
                    <span className="font-medium">{a.role}</span>{" "}
                    <span className="text-muted-foreground">{a.place}</span>
                  </span>
                  <span className="truncate text-xs text-muted-foreground">{a.email}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
