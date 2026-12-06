import type { CSSProperties } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { MoonStar } from "lucide-react";
import { loadPublicRestaurant } from "@/features/customer/server";
import { RestaurantProvider } from "@/components/customer/restaurant-context";
import { readableOn, safeHex } from "@/lib/color";

export async function generateMetadata({ params }: LayoutProps<"/r/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const restaurant = await loadPublicRestaurant(slug);
  return {
    title: restaurant ? `${restaurant.name} meni` : "Meni",
    robots: { index: false, follow: false },
  };
}

export async function generateViewport({ params }: LayoutProps<"/r/[slug]">): Promise<Viewport> {
  const { slug } = await params;
  const restaurant = await loadPublicRestaurant(slug);
  return { themeColor: safeHex(restaurant?.primaryColor) };
}

/**
 * Customer area of one restaurant. The tenant's brand colour becomes the `--brand` CSS variable,
 * so every customer screen picks it up without per-component theming.
 */
export default async function CustomerLayout({ children, params }: LayoutProps<"/r/[slug]">) {
  const { slug } = await params;
  const restaurant = await loadPublicRestaurant(slug);
  if (!restaurant) notFound();

  const brand = safeHex(restaurant.primaryColor);
  const accent = safeHex(restaurant.accentColor, "#f59e0b");
  const style = {
    "--brand": brand,
    "--brand-foreground": readableOn(brand),
    "--brand-accent": accent,
    "--ticket-rail": "var(--background)",
  } as CSSProperties;

  if (!restaurant.active) {
    return (
      <div style={style} className="grid min-h-dvh place-items-center bg-background px-6">
        <div className="max-w-sm space-y-4 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
            <MoonStar className="size-7" aria-hidden />
          </div>
          <h1 className="text-xl font-semibold">{restaurant.name} trenutno ne prima narudžbe</h1>
          <p className="text-sm text-muted-foreground">
            Digitalni meni ovog objekta nije aktivan. Za narudžbu se obratite osoblju.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={style} className="min-h-dvh bg-background">
      <RestaurantProvider value={restaurant}>{children}</RestaurantProvider>
    </div>
  );
}
