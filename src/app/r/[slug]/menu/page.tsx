import { loadPublicMenu } from "@/features/customer/server";
import { MenuView, type MenuNotice } from "@/components/customer/menu-view";
import type { MenuData } from "@/features/customer/hooks";

const NOTICES = new Set(["waiting", "disabled", "invalid", "rate"]);

export default async function MenuPage({ params, searchParams }: PageProps<"/r/[slug]/menu">) {
  const { slug } = await params;
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
  const notice = one(sp.notice);
  const menu = await loadPublicMenu(slug);

  return (
    <MenuView
      slug={slug}
      initialMenu={menu as MenuData | null}
      notice={notice && NOTICES.has(notice) ? (notice as MenuNotice) : null}
      welcome={one(sp.welcome) === "1"}
      qrToken={one(sp.t)}
    />
  );
}
