"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const ACCEPT = "image/jpeg,image/png,image/webp";
const MAX = 3 * 1024 * 1024;

/** Upload to /api/manager/uploads (or a custom endpoint) and return the stored URL. */
export function ImageUpload({
  value,
  onChange,
  endpoint = "/api/manager/uploads",
  aspect = "aspect-[4/3]",
  label = "Slika",
  contain,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  endpoint?: string;
  aspect?: string;
  label?: string;
  contain?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    if (file.size > MAX) {
      toast.error("Slika je prevelika (najviše 3 MB).");
      return;
    }
    const form = new FormData();
    form.append("file", file);
    setBusy(true);
    try {
      const { url } = await api<{ url: string }>(endpoint, { method: "POST", body: form });
      onChange(url);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <div className={cn("relative w-full overflow-hidden rounded-xl border bg-muted", aspect)}>
        {value ? (
          <Image
            src={value}
            alt={label}
            fill
            sizes="320px"
            unoptimized={value.endsWith(".svg")}
            className={contain ? "object-contain p-3" : "object-cover"}
          />
        ) : (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="grid size-full place-items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <span className="flex flex-col items-center gap-2">
              <ImagePlus className="size-6" aria-hidden />
              Dodaj sliku
            </span>
          </button>
        )}
        {busy ? (
          <div className="absolute inset-0 grid place-items-center bg-background/70">
            <Loader2 className="size-6 animate-spin" aria-label="Otpremam" />
          </div>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          <ImagePlus />
          {value ? "Zamijeni" : "Odaberi"}
        </Button>
        {value ? (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => onChange(null)}>
            <Trash2 />
            Ukloni
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">JPG, PNG ili WebP, najviše 3 MB.</p>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
