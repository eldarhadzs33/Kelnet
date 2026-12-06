"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { KeyRound, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/shared/feedback";
import { api, errorMessage } from "@/lib/api-client";
import { useRestaurant } from "./restaurant-context";
import { RestaurantLogo } from "./bits";

type JoinResponse =
  { status: "JOINED" } | { status: "PIN_REQUIRED" | "WAITING_FOR_WAITER" | "ORDERING_DISABLED"; tableNumber: number };

/** Shown only when the restaurant requires a table PIN (setting `requireTablePin`). */
export function JoinView({ slug, qrToken }: { slug: string; qrToken: string | null }) {
  const restaurant = useRestaurant();
  const router = useRouter();
  const [pin, setPin] = useState("");
  const join = useMutation({
    mutationFn: () => api<JoinResponse>(`/api/r/${slug}/join`, { method: "POST", body: { qrToken, pin } }),
    onSuccess: (res) => {
      if (res.status === "JOINED") router.replace(`/r/${slug}/menu?welcome=1`);
      else if (res.status === "WAITING_FOR_WAITER")
        router.replace(`/r/${slug}/menu?notice=waiting&t=${encodeURIComponent(qrToken ?? "")}`);
      else if (res.status === "ORDERING_DISABLED") router.replace(`/r/${slug}/menu?notice=disabled`);
    },
  });

  if (!qrToken) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-6">
        <EmptyState
          icon={QrCode}
          title="Skenirajte QR kod na stolu"
          description="PIN se unosi nakon skeniranja koda na vašem stolu."
          action={
            <Button asChild variant="outline">
              <Link href={`/r/${slug}/menu`}>Pregledaj meni</Link>
            </Button>
          }
        />
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6 py-10">
      <div className="space-y-4 text-center">
        <RestaurantLogo className="mx-auto size-16" />
        <h1 className="text-2xl font-semibold">{restaurant.name}</h1>
        <p className="text-muted-foreground">
          Unesite četverocifreni PIN stola. PIN vam daje konobar pri otvaranju stola.
        </p>
      </div>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          join.mutate();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="pin">PIN stola</Label>
          <Input
            id="pin"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{4}"
            maxLength={4}
            autoFocus
            className="num h-16 text-center text-3xl tracking-[0.5em]"
            aria-invalid={join.isError || undefined}
            aria-describedby={join.isError ? "pin-error" : undefined}
          />
          {join.isError ? (
            <p id="pin-error" className="text-sm font-medium text-destructive">
              {errorMessage(join.error)}
            </p>
          ) : null}
        </div>
        <Button
          type="submit"
          size="xl"
          className="w-full bg-brand text-brand-foreground hover:bg-brand/90"
          disabled={pin.length !== 4 || join.isPending}
        >
          <KeyRound />
          {join.isPending ? "Provjeravam…" : "Potvrdi PIN"}
        </Button>
      </form>
    </main>
  );
}
