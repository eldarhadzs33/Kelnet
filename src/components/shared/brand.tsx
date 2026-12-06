import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-8 shrink-0", className)}>
      <rect width="64" height="64" rx="16" fill="#047857" />
      <rect x="14" y="14" width="14" height="14" rx="3" fill="#ecfdf5" />
      <rect x="36" y="14" width="14" height="14" rx="3" fill="#ecfdf5" opacity=".7" />
      <rect x="14" y="36" width="14" height="14" rx="3" fill="#ecfdf5" opacity=".7" />
      <path
        d="M37 43l5 5 9-11"
        fill="none"
        stroke="#fbbf24"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Brand({ href = "/", className, inverted }: { href?: string; className?: string; inverted?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 font-semibold tracking-tight", className)}>
      <BrandMark />
      <span className={cn("text-lg", inverted && "text-white")}>SmartOrder</span>
    </Link>
  );
}
