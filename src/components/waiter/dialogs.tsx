"use client";

import { useState } from "react";
import { Banknote, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Reject / cancel with a mandatory reason (stored in the order history and shown to the guest). */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  suggestions,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  suggestions: string[];
  pending?: boolean;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const valid = reason.trim().length >= 3;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setReason("");
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <Button
              key={s}
              type="button"
              size="sm"
              variant={reason === s ? "default" : "outline"}
              onClick={() => setReason(s)}
            >
              {s}
            </Button>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reason">Razlog</Label>
          <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} rows={2} />
          <p className="text-xs text-muted-foreground">Gost vidi ovaj razlog na svom telefonu.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Odustani
          </Button>
          <Button variant="destructive" disabled={!valid || pending} onClick={() => onConfirm(reason.trim())}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentDialog({
  open,
  onOpenChange,
  tableNumber,
  totalMinor,
  requestedMethod,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tableNumber: number;
  totalMinor: number;
  requestedMethod: "CASH" | "CARD" | null;
  pending?: boolean;
  onConfirm: (method: "CASH" | "CARD") => void;
}) {
  const [method, setMethod] = useState<"CASH" | "CARD">(requestedMethod ?? "CASH");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Potvrdi plaćanje, sto {tableNumber}</DialogTitle>
          <DialogDescription>
            Potvrdite tek kada je novac ili kartica naplaćena. Nakon potvrde sto se oslobađa, a gosti moraju ponovo
            skenirati QR kod za novu narudžbu.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-xl bg-muted px-4 py-3">
          <p className="text-sm text-muted-foreground">Iznos za naplatu</p>
          <p className="num text-3xl font-semibold tracking-tight">{formatMoney(totalMinor)}</p>
          {requestedMethod ? (
            <p className="text-sm text-muted-foreground">
              Gost je odabrao: {requestedMethod === "CASH" ? "gotovina" : "kartica"}
            </p>
          ) : null}
        </div>
        <div role="radiogroup" aria-label="Način plaćanja" className="grid grid-cols-2 gap-2">
          {(
            [
              ["CASH", "Gotovina", Banknote],
              ["CARD", "Kartica", CreditCard],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={method === value}
              onClick={() => setMethod(value)}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-xl border-2 px-4 text-sm font-medium",
                method === value ? "border-primary bg-primary/5" : "border-border",
              )}
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Odustani
          </Button>
          <Button size="lg" disabled={pending} onClick={() => onConfirm(method)}>
            {pending ? "Potvrđujem…" : `Naplaćeno ${formatMoney(totalMinor)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
