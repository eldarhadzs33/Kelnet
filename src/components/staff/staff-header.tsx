import Link from "next/link";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/shared/brand";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { logoutAction } from "@/features/auth/actions";
import { canAccessArea, type StaffArea } from "@/features/auth/permissions";
import { ROLE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { StaffContext } from "@/server/authorization/context";

const AREAS: { area: Exclude<StaffArea, "admin">; href: string; label: string }[] = [
  { area: "waiter", href: "/waiter", label: "Konobar" },
  { area: "kitchen", href: "/kitchen", label: "Kuhinja" },
  { area: "bar", href: "/bar", label: "Šank" },
  { area: "manager", href: "/manager", label: "Upravljanje" },
];

/** Top bar for the operational screens (waiter, kitchen, bar). */
export function StaffHeader({
  ctx,
  current,
  title,
  dark,
}: {
  ctx: StaffContext;
  current: Exclude<StaffArea, "admin">;
  title: string;
  /** Kitchen/bar boards are always dark. */
  dark?: boolean;
}) {
  const areas = AREAS.filter((a) => canAccessArea(ctx.role, a.area, ctx.modules));
  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b backdrop-blur",
        dark ? "border-white/10 bg-[#121614]/90 text-white" : "bg-background/90",
      )}
    >
      <div className="flex h-14 items-center gap-3 px-3 sm:px-5">
        <BrandMark className="size-7" />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className={cn("truncate text-xs", dark ? "text-white/60" : "text-muted-foreground")}>
            {ctx.restaurant.name}
          </p>
        </div>

        {areas.length > 1 ? (
          <nav aria-label="Radna mjesta" className="ml-2 hidden items-center gap-1 md:flex">
            {areas.map((a) => (
              <Link
                key={a.area}
                href={a.href}
                aria-current={a.area === current ? "page" : undefined}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                  a.area === current
                    ? dark
                      ? "bg-white/10"
                      : "bg-muted"
                    : dark
                      ? "text-white/60 hover:text-white"
                      : "text-muted-foreground hover:text-foreground",
                )}
              >
                {a.label}
              </Link>
            ))}
          </nav>
        ) : null}

        <div className="ml-auto flex items-center gap-1">
          <div className="mr-2 hidden text-right leading-tight sm:block">
            <p className="text-sm font-medium">{ctx.name}</p>
            <p className={cn("text-xs", dark ? "text-white/60" : "text-muted-foreground")}>{ROLE_LABEL[ctx.role]}</p>
          </div>
          {dark ? null : <ThemeToggle />}
          <form action={logoutAction}>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              className={cn(dark && "text-white hover:bg-white/10 hover:text-white")}
            >
              <LogOut />
              <span className="hidden sm:inline">Odjava</span>
            </Button>
          </form>
        </div>
      </div>
      {areas.length > 1 ? (
        <nav aria-label="Radna mjesta" className={cn("flex scrollbar-none gap-1 overflow-x-auto px-3 pb-2 md:hidden")}>
          {areas.map((a) => (
            <Link
              key={a.area}
              href={a.href}
              aria-current={a.area === current ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-full px-3 py-1 text-sm font-medium",
                a.area === current
                  ? dark
                    ? "bg-white/15"
                    : "bg-foreground text-background"
                  : dark
                    ? "text-white/60"
                    : "text-muted-foreground",
              )}
            >
              {a.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
