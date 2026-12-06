import {
  BellRing,
  CheckCheck,
  ChefHat,
  CircleDashed,
  CircleSlash,
  Clock3,
  HandPlatter,
  Receipt,
  Sparkles,
  Users,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { OrderStatus } from "@/generated/prisma/enums";
import { ORDER_STATUS_SHORT } from "@/lib/labels";
import { TABLE_STATUS_META, type TableLiveStatus } from "@/features/tables/domain";
import { cn } from "@/lib/utils";

/** Status colours are CSS variables (--status-*) and are ALWAYS paired with an icon and text. */
export const TABLE_STATUS_STYLE: Record<TableLiveStatus, { color: string; icon: LucideIcon }> = {
  FREE: { color: "var(--status-free)", icon: CircleDashed },
  OCCUPIED: { color: "var(--status-occupied)", icon: Users },
  NEW_ORDER: { color: "var(--status-new)", icon: Sparkles },
  IN_PREPARATION: { color: "var(--status-prep)", icon: ChefHat },
  READY: { color: "var(--status-ready)", icon: HandPlatter },
  BILL_REQUESTED: { color: "var(--status-bill)", icon: Receipt },
};

export function TableStatusPill({ status, className }: { status: TableLiveStatus; className?: string }) {
  const { color, icon: Icon } = TABLE_STATUS_STYLE[status];
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", className)}
      style={{ color, backgroundColor: `color-mix(in oklab, ${color} 13%, transparent)` }}
    >
      <Icon className="size-3.5" aria-hidden />
      {TABLE_STATUS_META[status].label}
    </span>
  );
}

const ORDER_STYLE: Record<OrderStatus, { color: string; icon: LucideIcon }> = {
  PENDING: { color: "var(--status-new)", icon: BellRing },
  ACCEPTED: { color: "var(--status-occupied)", icon: Clock3 },
  IN_PREPARATION: { color: "var(--status-prep)", icon: ChefHat },
  READY: { color: "var(--status-ready)", icon: HandPlatter },
  DELIVERED: { color: "var(--status-free)", icon: CheckCheck },
  REJECTED: { color: "var(--status-bill)", icon: XCircle },
  CANCELLED: { color: "var(--muted-foreground)", icon: CircleSlash },
};

export function OrderStatusPill({
  status,
  label,
  className,
}: {
  status: OrderStatus;
  label?: string;
  className?: string;
}) {
  const { color, icon: Icon } = ORDER_STYLE[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        className,
      )}
      style={{ color, backgroundColor: `color-mix(in oklab, ${color} 12%, transparent)` }}
    >
      <Icon className="size-3.5" aria-hidden />
      {label ?? ORDER_STATUS_SHORT[status]}
    </span>
  );
}

/** Generic status pill: colour token + icon + text (never colour alone). */
export function StatusPill({
  color,
  icon: Icon,
  children,
  className,
}: {
  color: string;
  icon: LucideIcon;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        className,
      )}
      style={{ color, backgroundColor: `color-mix(in oklab, ${color} 12%, transparent)` }}
    >
      <Icon className="size-3.5" aria-hidden />
      {children}
    </span>
  );
}
