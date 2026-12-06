"use client";

import { useState } from "react";
import { bs } from "react-day-picker/locale";
import { CalendarDays, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { dayKeyLong } from "@/lib/time";
import { cn } from "@/lib/utils";

const KEY = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-05" ↔ local calendar date (no time zone shifts: only the date parts are used). */
function keyToDate(key: string): Date | undefined {
  if (!KEY.test(key)) return undefined;
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function dateToKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Date picker that always shows DD.MM.YYYY and a Bosnian calendar, whatever the
 * device locale is (native <input type="date"> follows the browser's language).
 * Value is a "YYYY-MM-DD" day key, or "" when empty.
 */
export function DateField({
  id,
  value,
  onChange,
  placeholder = "Odaberi datum",
  clearable = true,
  min,
  max,
  className,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (key: string) => void;
  placeholder?: string;
  clearable?: boolean;
  min?: string;
  max?: string;
  className?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = keyToDate(value);
  const minDate = min ? keyToDate(min) : undefined;
  const maxDate = max ? keyToDate(max) : undefined;
  const disabled = [...(minDate ? [{ before: minDate }] : []), ...(maxDate ? [{ after: maxDate }] : [])];

  return (
    <div className={cn("relative w-40", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-invalid={invalid}
            className={cn(
              "num w-full justify-start px-3 font-normal",
              !selected && "text-muted-foreground",
              clearable && selected && "pr-8",
            )}
          >
            <CalendarDays className="text-muted-foreground" aria-hidden />
            {selected ? dayKeyLong(value) : placeholder}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            locale={bs}
            weekStartsOn={1}
            selected={selected}
            defaultMonth={selected ?? maxDate}
            disabled={disabled.length ? disabled : undefined}
            onSelect={(d) => {
              if (d) onChange(dateToKey(d));
              setOpen(false);
            }}
            autoFocus
          />
        </PopoverContent>
      </Popover>
      {clearable && selected ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Obriši datum"
          className="absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
