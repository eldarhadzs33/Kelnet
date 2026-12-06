import "server-only";
import { db } from "@/server/db";
import { DEMO_ACCOUNTS } from "@/lib/demo";
import { qrSvg } from "./table.service";
import { tableQrUrl } from "./tenant";

/** SVG markup → data URL usable in <img> (no innerHTML needed). */
const svgDataUrl = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

export function appBaseUrl(): string {
  return (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * Everything the demo landing page needs: per active restaurant a few FREE tables with their real,
 * scannable QR codes, plus the matching demo accounts. Only call this when isDemoMode() is true:
 * table QR tokens are secrets in a real deployment.
 */
export async function getDemoLaunchpad() {
  const restaurants = await db.restaurant.findMany({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    take: 4,
    include: {
      settings: { select: { primaryColor: true, accentColor: true, logoUrl: true } },
      modules: { where: { enabled: true }, select: { module: true } },
      tables: {
        where: { active: true, sessions: { none: { status: "OPEN" } } },
        orderBy: { number: "asc" },
        take: 4,
        select: { number: true, qrToken: true },
      },
      _count: { select: { tables: { where: { active: true } } } },
    },
  });

  const base = appBaseUrl();
  return {
    baseUrl: base,
    baseQr: svgDataUrl(await qrSvg(`${base}/`)),
    restaurants: await Promise.all(
      restaurants.map(async (r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        city: r.city,
        primaryColor: r.settings?.primaryColor ?? "#047857",
        logoUrl: r.settings?.logoUrl ?? null,
        kitchen: r.modules.some((m) => m.module === "KITCHEN_DISPLAY"),
        bar: r.modules.some((m) => m.module === "BAR_DISPLAY"),
        tableCount: r._count.tables,
        freeTables: await Promise.all(
          r.tables.map(async (t) => {
            const url = tableQrUrl(r.slug, t.qrToken);
            return { number: t.number, url, qr: svgDataUrl(await qrSvg(url)) };
          }),
        ),
        accounts: DEMO_ACCOUNTS.filter((a) => a.place === r.name).map((a) => ({
          role: a.role,
          email: a.email,
          area: a.area,
        })),
      })),
    ),
    admin: DEMO_ACCOUNTS.find((a) => a.area === "/admin") ?? null,
  };
}

export type DemoLaunchpad = Awaited<ReturnType<typeof getDemoLaunchpad>>;
