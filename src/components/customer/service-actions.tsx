"use client";

import { useState } from "react";
import { Banknote, BellRing, Check, CreditCard, Receipt } from "lucide-react";
import { toast } from "sonner";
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
import { errorMessage } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { PAYMENT_METHOD_LABEL, SERVICE_REASON_LABEL } from "@/lib/labels";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useCustomerMutation, type CustomerStateData } from "@/features/customer/hooks";
import type { CallWaiterInput, BillRequestInput } from "@/features/service-requests/schemas";

type Reason = CallWaiterInput["reason"];
type Method = BillRequestInput["paymentMethod"];

const REASONS: Reason[] = ["ADDITIONAL_ORDER", "MENU_QUESTION", "NEED_HELP", "OTHER"];

function ChoiceTile({
  selected,
  onSelect,
  children,
  className,
}: {
  selected: boolean;
  onSelect: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex items-center gap-3 rounded-xl border-2 bg-card px-4 py-3 text-left text-sm font-medium transition-colors",
        selected
          ? "border-brand bg-[color-mix(in_oklab,var(--brand)_8%,transparent)]"
          : "border-border hover:border-foreground/20",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function CallWaiterButton({
  slug,
  state,
  className,
  size = "xl",
}: {
  slug: string;
  state: CustomerStateData | undefined;
  className?: string;
  size?: "xl" | "lg";
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason>("NEED_HELP");
  const [note, setNote] = useState("");
  const mutation = useCustomerMutation<CallWaiterInput>(slug, "call-waiter");
  const pending = state?.openRequests.find((r) => r.type === "CALL_WAITER");

  const submit = () =>
    mutation.mutate(
      { reason, note: note.trim() || null },
      {
        onSuccess: () => {
          setOpen(false);
          setNote("");
          toast.success("Konobar je pozvan", { description: "Uskoro dolazi do vašeg stola." });
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  if (pending) {
    return (
      <Button variant="outline" size={size} className={cn("rounded-2xl", className)} disabled>
        <Check className="text-[var(--status-free)]" />
        Konobar je pozvan u {formatTime(pending.createdAt)}
      </Button>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        size={size}
        className={cn("rounded-2xl bg-card", className)}
        onClick={() => setOpen(true)}
      >
        <BellRing />
        Pozovi konobara
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pozovi konobara</DialogTitle>
            <DialogDescription>Odaberite razlog da bi konobar znao s čime dolazi.</DialogDescription>
          </DialogHeader>
          <div role="radiogroup" aria-label="Razlog poziva" className="grid grid-cols-2 gap-2">
            {REASONS.map((r) => (
              <ChoiceTile key={r} selected={reason === r} onSelect={() => setReason(r)} className="min-h-14">
                {SERVICE_REASON_LABEL[r]}
              </ChoiceTile>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="call-note">Napomena (nije obavezno)</Label>
            <Textarea
              id="call-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={200}
              rows={2}
              placeholder="npr. treba nam još jedna stolica"
            />
          </div>
          <DialogFooter>
            <Button
              size="xl"
              className="w-full bg-brand text-brand-foreground hover:bg-brand/90"
              onClick={submit}
              disabled={mutation.isPending}
            >
              <BellRing />
              {mutation.isPending ? "Šaljem poziv…" : "Pozovi konobara"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function BillButton({
  slug,
  state,
  className,
  size = "xl",
}: {
  slug: string;
  state: CustomerStateData | undefined;
  className?: string;
  size?: "xl" | "lg";
}) {
  const bill = state?.bill;
  const requested = bill?.status === "PAYMENT_REQUESTED";
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<Method>((bill?.requestedPaymentMethod as Method | null) ?? "CASH");
  const mutation = useCustomerMutation<BillRequestInput>(slug, "bill-request");
  const total = bill?.totalMinor ?? 0;

  const openDialog = () => {
    if (bill?.requestedPaymentMethod) setMethod(bill.requestedPaymentMethod as Method);
    setOpen(true);
  };

  const submit = () =>
    mutation.mutate(
      { paymentMethod: method },
      {
        onSuccess: () => {
          setOpen(false);
          toast.success(requested ? "Način plaćanja je promijenjen" : "Račun je zatražen", {
            description: `${PAYMENT_METHOD_LABEL[method]}. Konobar dolazi s računom.`,
          });
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  return (
    <>
      <Button
        variant={requested ? "secondary" : "outline"}
        size={size}
        className={cn("rounded-2xl", !requested && "bg-card", className)}
        onClick={openDialog}
      >
        {requested ? <Check className="text-[var(--status-free)]" /> : <Receipt />}
        {requested
          ? `Račun zatražen (${PAYMENT_METHOD_LABEL[bill!.requestedPaymentMethod as Method] ?? ""})`
          : "Zatraži račun"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{requested ? "Promijeni način plaćanja" : "Zatraži račun"}</DialogTitle>
            <DialogDescription>
              {total > 0
                ? "Konobar donosi račun za cijeli sto. Plaćanje potvrđuje konobar."
                : "Račun je dostupan kada konobar prihvati vašu prvu narudžbu."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-baseline justify-between rounded-xl bg-muted px-4 py-3">
            <span className="text-sm text-muted-foreground">Ukupno za platiti</span>
            <span className="num text-2xl font-semibold">{formatMoney(total)}</span>
          </div>
          <div role="radiogroup" aria-label="Način plaćanja" className="grid grid-cols-2 gap-2">
            <ChoiceTile selected={method === "CASH"} onSelect={() => setMethod("CASH")} className="min-h-16">
              <Banknote className="size-5 shrink-0" aria-hidden />
              Gotovina
            </ChoiceTile>
            <ChoiceTile selected={method === "CARD"} onSelect={() => setMethod("CARD")} className="min-h-16">
              <CreditCard className="size-5 shrink-0" aria-hidden />
              Kartica
            </ChoiceTile>
          </div>
          <DialogFooter>
            <Button
              size="xl"
              className="w-full bg-brand text-brand-foreground hover:bg-brand/90"
              onClick={submit}
              disabled={mutation.isPending || total <= 0}
            >
              <Receipt />
              {mutation.isPending ? "Šaljem…" : requested ? "Sačuvaj promjenu" : "Zatraži račun"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
