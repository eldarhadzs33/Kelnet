"use client";

import { cn } from "@/lib/utils";

const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
const MINUTE_STEPS = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

const selectClass =
  "h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-1.5 text-center text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

/**
 * Time of day in the 24-hour clock ("HH:MM"). A native `<input type="time">` follows the
 * browser's language and may show AM/PM, so this uses two dropdowns instead.
 * Minutes go in steps of 5; an existing value in between (e.g. 07:10) is still shown.
 */
export function TimeField24({
  value,
  onChange,
  disabled,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label: string;
  className?: string;
}) {
  const [hour = "00", minute = "00"] = value.split(":");
  const minutes = MINUTE_STEPS.includes(minute) ? MINUTE_STEPS : [...MINUTE_STEPS, minute].sort();
  return (
    <div role="group" aria-label={label} className={cn("flex items-center gap-1", className)}>
      <select
        aria-label={`${label}, sat`}
        value={hour}
        disabled={disabled}
        onChange={(e) => onChange(`${e.target.value}:${minute}`)}
        className={selectClass}
      >
        {HOURS.map((h) => (
          <option key={h} value={h} className="bg-background text-foreground">
            {h}
          </option>
        ))}
      </select>
      <span aria-hidden className="text-muted-foreground">
        :
      </span>
      <select
        aria-label={`${label}, minute`}
        value={minute}
        disabled={disabled}
        onChange={(e) => onChange(`${hour}:${e.target.value}`)}
        className={selectClass}
      >
        {minutes.map((m) => (
          <option key={m} value={m} className="bg-background text-foreground">
            {m}
          </option>
        ))}
      </select>
    </div>
  );
}
