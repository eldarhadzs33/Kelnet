import { readableOn, safeHex } from "@/lib/color";
import type { getPrintableCards } from "@/server/services/table.service";
import { PrintButton } from "./print-button";

type Data = Awaited<ReturnType<typeof getPrintableCards>>;

/**
 * Table tent cards for printing (A4: 2 × 2 cards of A6). The QR SVG is generated on the server
 * by the qrcode library from our own URL, so inlining it is safe.
 */
export function QrCards({ data }: { data: Data }) {
  const brand = safeHex(data.restaurant.primaryColor);
  const ink = readableOn(brand);
  return (
    <div className="min-h-dvh bg-[#e9ece8] py-8 print:bg-white print:py-0">
      <style>{`@page { size: A4; margin: 10mm; } @media print { .qr-card { break-inside: avoid; } }`}</style>
      <div className="mx-auto mb-6 flex max-w-[190mm] items-center justify-between gap-4 px-4 print:hidden">
        <p className="text-sm text-[#5d6661]">
          {data.cards.length} {data.cards.length === 1 ? "kartica" : "kartica"} za štampu. Izrežite po isprekidanoj
          liniji.
        </p>
        <PrintButton />
      </div>
      <div className="mx-auto grid max-w-[190mm] grid-cols-2 gap-[6mm] px-4 print:px-0">
        {data.cards.map((c) => (
          <article
            key={c.id}
            className="qr-card flex h-[130mm] flex-col overflow-hidden rounded-[4mm] border border-dashed border-[#9aa59f] bg-white text-[#1b201e]"
          >
            <header
              className="flex items-center gap-3 px-[6mm] py-[4mm]"
              style={{ backgroundColor: brand, color: ink }}
            >
              {data.restaurant.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- print layout, plain image is intended
                <img
                  src={data.restaurant.logoUrl}
                  alt=""
                  className="size-[11mm] rounded-[2mm] bg-white object-contain p-[1mm]"
                />
              ) : null}
              <p className="text-[5mm] leading-tight font-semibold">{data.restaurant.name}</p>
            </header>
            <div className="flex flex-1 flex-col items-center justify-center gap-[3mm] px-[6mm]">
              <p className="text-[9mm] leading-none font-bold tracking-tight">Sto {c.number}</p>
              <div className="size-[58mm]" dangerouslySetInnerHTML={{ __html: c.svg }} />
              <p className="text-[6mm] leading-none font-semibold">Skeniraj i naruči</p>
            </div>
            <ol className="flex justify-between gap-2 border-t border-dashed border-[#c3c9c4] px-[6mm] py-[3mm] text-[2.8mm] text-[#5d6661]">
              <li>1. Skeniraj kamerom</li>
              <li>2. Odaberi iz menija</li>
              <li>3. Plaćaš kod konobara</li>
            </ol>
          </article>
        ))}
      </div>
    </div>
  );
}
