import {
  AlertTriangle,
  BadgeCheck,
  CircleCheck,
  CircleSlash,
  Hourglass,
  PauseCircle,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { StatusPill } from "@/components/shared/status";
import { RESTAURANT_STATUS_LABEL, SUBSCRIPTION_STATUS_LABEL } from "@/lib/labels";
import type { RestaurantStatus, SubscriptionStatus } from "@/generated/prisma/enums";

const SUB_STYLE: Record<SubscriptionStatus, { color: string; icon: LucideIcon }> = {
  TRIAL: { color: "var(--status-occupied)", icon: Hourglass },
  ACTIVE: { color: "var(--status-free)", icon: BadgeCheck },
  PAST_DUE: { color: "var(--status-new)", icon: AlertTriangle },
  CANCELLED: { color: "var(--muted-foreground)", icon: CircleSlash },
  EXPIRED: { color: "var(--status-bill)", icon: XCircle },
};

export function SubscriptionPill({ status, className }: { status: string; className?: string }) {
  const s = status as SubscriptionStatus;
  const style = SUB_STYLE[s] ?? SUB_STYLE.CANCELLED;
  return (
    <StatusPill color={style.color} icon={style.icon} className={className}>
      {SUBSCRIPTION_STATUS_LABEL[s] ?? status}
    </StatusPill>
  );
}

export function RestaurantStatusPill({ status, className }: { status: string; className?: string }) {
  const active = status === "ACTIVE";
  return (
    <StatusPill
      color={active ? "var(--status-free)" : "var(--muted-foreground)"}
      icon={active ? CircleCheck : PauseCircle}
      className={className}
    >
      {RESTAURANT_STATUS_LABEL[status as RestaurantStatus] ?? status}
    </StatusPill>
  );
}

/** Square brand swatch with the logo (or the first letter) – identifies a tenant in lists. */
export function RestaurantMark({
  name,
  color,
  logoUrl,
  size = "md",
}: {
  name: string;
  color: string;
  logoUrl: string | null;
  size?: "md" | "lg";
}) {
  const box = size === "lg" ? "size-14 rounded-xl text-xl" : "size-9 rounded-lg text-sm";
  return logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- tiny tenant logo (SVG or upload)
    <img src={logoUrl} alt="" className={`${box} shrink-0 border object-cover`} />
  ) : (
    <span
      aria-hidden
      className={`${box} grid shrink-0 place-items-center font-semibold text-white`}
      style={{ backgroundColor: color }}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
