import { readableOn } from "@/lib/color";
import { cn } from "@/lib/utils";

/** Decorative stand-in QR (non-scannable) for when no real table code may be shown. */
function PlaceholderQr() {
  const cells: [number, number][] = [];
  // Deterministic pseudo-pattern, avoiding the three finder corners.
  for (let y = 0; y < 21; y++)
    for (let x = 0; x < 21; x++) {
      const finder = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
      if (!finder && (x * 7 + y * 13 + x * y) % 5 < 2) cells.push([x, y]);
    }
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} fill="#1b201e" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="#fff" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="#1b201e" />
    </g>
  );
  return (
    <svg viewBox="-1 -1 23 23" className="size-full" aria-hidden>
      <rect x={-1} y={-1} width={23} height={23} fill="#fff" />
      {cells.map(([x, y]) => (
        <rect key={`${x}:${y}`} x={x} y={y} width={1} height={1} fill="#1b201e" />
      ))}
      {finder(0, 0)}
      {finder(14, 0)}
      {finder(0, 14)}
    </svg>
  );
}

/**
 * The object every guest meets first: a standing table card with the table number and its QR code.
 * With `qr` it is a real, scannable code; without it a decorative pattern.
 */
export function TableTent({
  restaurant,
  color,
  logoUrl,
  tableNumber,
  qr,
  className,
}: {
  restaurant: string;
  color: string;
  logoUrl: string | null;
  tableNumber: number;
  qr: string | null;
  className?: string;
}) {
  const ink = readableOn(color);
  return (
    <figure className={cn("relative mx-auto w-full max-w-[19rem]", className)}>
      <div className="relative z-10 overflow-hidden rounded-[1.4rem] bg-white shadow-[0_2px_0_rgb(27_32_30/6%),0_30px_60px_-30px_rgb(27_32_30/55%)] ring-1 ring-black/5">
        <div className="flex items-center gap-3 px-5 py-4" style={{ backgroundColor: color, color: ink }}>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- small local SVG logo
            <img src={logoUrl} alt="" className="size-9 rounded-lg bg-white/90 p-0.5" />
          ) : null}
          <span className="text-lg font-semibold tracking-tight">{restaurant}</span>
        </div>
        <div className="px-6 pt-5 pb-6 text-center text-[#1b201e]">
          <p className="text-4xl font-bold tracking-tight">Sto {tableNumber}</p>
          <div className="mx-auto mt-4 aspect-square w-full max-w-[13.5rem] rounded-xl border border-black/10 bg-white p-2.5">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- inline SVG QR (data URL)
              <img src={qr} alt={`QR kod za sto ${tableNumber}, ${restaurant}`} className="size-full" />
            ) : (
              <PlaceholderQr />
            )}
          </div>
          <p className="mt-4 text-xl font-semibold">Skeniraj i naruči</p>
          <p className="mt-1 text-sm text-neutral-500">Bez aplikacije i bez prijave</p>
        </div>
      </div>
      {/* Contact shadow: the card stands on a table. */}
      <div aria-hidden className="mx-auto -mt-3 h-6 w-[85%] rounded-[50%] bg-black/20 blur-md" />
      {qr ? null : <figcaption className="sr-only">Primjer kartice sa QR kodom na stolu</figcaption>}
    </figure>
  );
}
