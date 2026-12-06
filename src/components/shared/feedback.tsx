import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 px-6 py-12 text-center", className)}>
      <div className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
        <Icon className="size-6" aria-hidden />
      </div>
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        {description ? <p className="mx-auto max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function ModuleDisabled({
  name,
  description = "Ovaj modul nije uključen za vaš objekat. Za aktivaciju kontaktirajte SmartOrder administratora. Narudžbe za ovu stanicu u međuvremenu vodi konobar.",
  className,
}: {
  name: string;
  description?: string;
  className?: string;
}) {
  return (
    <div className={cn("grid min-h-[60vh] place-items-center p-6", className)}>
      <EmptyState icon={Lock} title={`${name} nije aktivan`} description={description} />
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <div className="text-sm text-muted-foreground">{description}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "primary" | "amber";
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-xl border bg-card p-4",
        tone === "primary" && "border-transparent bg-primary text-primary-foreground",
        tone === "amber" && "border-amber/30 bg-accent",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn("text-sm", tone === "primary" ? "text-primary-foreground/80" : "text-muted-foreground")}>
          {label}
        </span>
        {Icon ? <Icon className="size-4 opacity-70" aria-hidden /> : null}
      </div>
      <div className="num text-2xl font-semibold tracking-tight">{value}</div>
      {hint ? (
        <div className={cn("text-xs", tone === "primary" ? "text-primary-foreground/75" : "text-muted-foreground")}>
          {hint}
        </div>
      ) : null}
    </div>
  );
}
