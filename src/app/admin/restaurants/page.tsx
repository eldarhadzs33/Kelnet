import type { Metadata } from "next";
import { RestaurantsView } from "@/components/admin/restaurants-view";

export const metadata: Metadata = { title: "Objekti" };

export default async function AdminRestaurantsPage({ searchParams }: PageProps<"/admin/restaurants">) {
  const sp = await searchParams;
  return <RestaurantsView openCreate={sp.novi === "1"} />;
}
