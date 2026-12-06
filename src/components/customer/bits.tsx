"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Coffee, Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useRestaurant } from "./restaurant-context";

/** Product photo with a quiet fallback for products without an image. */
export function ProductImage({
  src,
  alt,
  sizes,
  className,
  muted,
  priority,
}: {
  src: string | null;
  alt: string;
  sizes: string;
  className?: string;
  muted?: boolean;
  priority?: boolean;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          quality={70}
          priority={priority}
          className={cn("object-cover", muted && "opacity-60 grayscale")}
        />
      ) : (
        <div className="grid size-full place-items-center text-muted-foreground/60">
          <Coffee className="size-1/3 max-h-10 max-w-10" aria-hidden />
        </div>
      )}
    </div>
  );
}

export function RestaurantLogo({ className }: { className?: string }) {
  const r = useRestaurant();
  if (!r.logoUrl) {
    return (
      <div
        className={cn("grid place-items-center rounded-2xl bg-brand font-semibold text-brand-foreground", className)}
        aria-hidden
      >
        {r.name.slice(0, 1)}
      </div>
    );
  }
  return (
    <div className={cn("relative overflow-hidden rounded-2xl bg-white", className)}>
      <Image
        src={r.logoUrl}
        alt={`${r.name} logo`}
        fill
        sizes="64px"
        unoptimized={r.logoUrl.endsWith(".svg")}
        className="object-contain"
      />
    </div>
  );
}

export function TableChip({ number, className }: { number: number | null | undefined; className?: string }) {
  if (!number) return null;
  return (
    <span
      className={cn(
        "num inline-flex h-8 items-center rounded-full bg-foreground px-3 text-sm font-semibold text-background",
        className,
      )}
    >
      Sto {number}
    </span>
  );
}

/** Compact sticky bar for the cart and order screens. */
export function CustomerTopBar({
  title,
  backHref,
  tableNumber,
  actions,
}: {
  title: string;
  backHref: string;
  tableNumber?: number | null;
  actions?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-3">
        <Button asChild variant="ghost" size="icon-lg" className="rounded-full">
          <Link href={backHref} aria-label="Nazad na meni">
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <h1 className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h1>
        {actions}
        <TableChip number={tableNumber} />
      </div>
    </header>
  );
}

export function QuantityStepper({
  value,
  onChange,
  max,
  min = 1,
  size = "default",
  allowRemove,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  max: number;
  min?: number;
  size?: "default" | "lg";
  /** At the minimum, the minus button turns into a remove button (value 0). */
  allowRemove?: boolean;
  label: string;
}) {
  const lg = size === "lg";
  const removing = allowRemove && value <= min;
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("inline-flex items-center rounded-full border bg-card", lg ? "h-12 p-1" : "h-10 p-0.5")}
    >
      <Button
        type="button"
        variant="ghost"
        size={lg ? "icon-lg" : "icon"}
        className={cn("rounded-full", lg && "size-10", removing && "text-destructive")}
        onClick={() => onChange(removing ? 0 : Math.max(min, value - 1))}
        disabled={!allowRemove && value <= min}
        aria-label={removing ? "Ukloni iz korpe" : "Smanji količinu"}
      >
        {removing ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
      </Button>
      <span className={cn("num text-center font-semibold", lg ? "w-10 text-lg" : "w-8")} aria-live="polite">
        {value}
      </span>
      <Button
        type="button"
        variant="ghost"
        size={lg ? "icon-lg" : "icon"}
        className={cn("rounded-full", lg && "size-10")}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label="Povećaj količinu"
      >
        <Plus className="size-4" />
      </Button>
    </div>
  );
}

/** Inline notice used for session/ordering states on customer screens. */
export function Notice({
  icon: Icon,
  tone = "neutral",
  title,
  children,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone?: "neutral" | "warning" | "danger" | "brand";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex gap-3 rounded-2xl border p-4 text-sm",
        tone === "neutral" && "bg-card",
        tone === "warning" && "border-amber/40 bg-accent text-accent-foreground",
        tone === "danger" && "border-destructive/30 bg-destructive/5",
        tone === "brand" && "border-transparent bg-brand text-brand-foreground",
      )}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-semibold">{title}</p>
        {children ? (
          <div
            className={cn(
              tone === "brand" ? "opacity-90" : "text-muted-foreground",
              tone === "warning" && "text-accent-foreground/80",
            )}
          >
            {children}
          </div>
        ) : null}
        {action ? <div className="pt-2">{action}</div> : null}
      </div>
    </div>
  );
}
