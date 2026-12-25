"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  BarChart3,
  Building2,
  CalendarClock,
  ChefHat,
  ClipboardList,
  ConciergeBell,
  CreditCard,
  LayoutDashboard,
  LogOut,
  QrCode,
  Settings,
  UsersRound,
  UtensilsCrossed,
  Wine,
  type LucideIcon,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { BrandMark } from "@/components/shared/brand";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { logoutAction } from "@/features/auth/actions";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

const MANAGER_NAV: { label: string; items: NavItem[] }[] = [
  {
    label: "Poslovanje",
    items: [
      { href: "/manager", label: "Pregled", icon: LayoutDashboard, exact: true },
      { href: "/manager/analytics", label: "Analitika", icon: BarChart3 },
      { href: "/manager/orders", label: "Narudžbe", icon: ClipboardList },
    ],
  },
  {
    label: "Objekat",
    items: [
      { href: "/manager/menu", label: "Meni", icon: UtensilsCrossed },
      { href: "/manager/tables", label: "Stolovi i QR", icon: QrCode },
      { href: "/manager/staff", label: "Osoblje", icon: UsersRound },
      { href: "/manager/shifts", label: "Smjene i rejoni", icon: CalendarClock },
      { href: "/manager/settings", label: "Postavke", icon: Settings },
    ],
  },
];

const ADMIN_NAV: { label: string; items: NavItem[] }[] = [
  {
    label: "Platforma",
    items: [
      { href: "/admin", label: "Pregled", icon: LayoutDashboard, exact: true },
      { href: "/admin/restaurants", label: "Objekti", icon: Building2 },
      { href: "/admin/subscriptions", label: "Pretplate", icon: CreditCard },
      { href: "/admin/settings", label: "Postavke", icon: Settings },
    ],
  },
];

const OPERATIONS: Record<"waiter" | "kitchen" | "bar", NavItem> = {
  waiter: { href: "/waiter", label: "Konobar", icon: ConciergeBell },
  kitchen: { href: "/kitchen", label: "Kuhinja", icon: ChefHat },
  bar: { href: "/bar", label: "Šank", icon: Wine },
};

export function DashboardShell({
  variant,
  title,
  subtitle,
  user,
  operations = [],
  children,
}: {
  variant: "manager" | "admin";
  title: string;
  subtitle: string;
  user: { name: string; role: string };
  /** Operational screens the manager can open (depends on enabled modules). */
  operations?: ("waiter" | "kitchen" | "bar")[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const groups = variant === "manager" ? MANAGER_NAV : ADMIN_NAV;
  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <div className="flex items-center gap-2.5 px-1 py-1.5">
            <BrandMark className="size-8" />
            <div className="min-w-0 leading-tight group-data-[collapsible=icon]:hidden">
              <p className="truncate text-sm font-semibold">{title}</p>
              <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          {groups.map((g) => (
            <SidebarGroup key={g.label}>
              <SidebarGroupLabel>{g.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {g.items.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton asChild isActive={isActive(item)} tooltip={item.label}>
                        <Link href={item.href}>
                          <item.icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
          {operations.length > 0 ? (
            <SidebarGroup>
              <SidebarGroupLabel>Radna mjesta</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {operations.map((key) => {
                    const item = OPERATIONS[key];
                    return (
                      <SidebarMenuItem key={key}>
                        <SidebarMenuButton asChild tooltip={item.label}>
                          <Link href={item.href}>
                            <item.icon />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ) : null}
        </SidebarContent>
        <SidebarFooter>
          <div className="px-2 py-1 leading-tight group-data-[collapsible=icon]:hidden">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.role}</p>
          </div>
          <SidebarMenu>
            <SidebarMenuItem>
              <form action={logoutAction}>
                <SidebarMenuButton type="submit" tooltip="Odjava">
                  <LogOut />
                  <span>Odjava</span>
                </SidebarMenuButton>
              </form>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur sm:px-5">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 h-5" />
          <span className="truncate text-sm text-muted-foreground">{subtitle}</span>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </header>
        <div className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
