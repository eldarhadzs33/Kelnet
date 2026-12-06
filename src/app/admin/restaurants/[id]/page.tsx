import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RestaurantDetail } from "@/components/admin/restaurant-detail";

export const metadata: Metadata = { title: "Objekat" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminRestaurantPage({ params }: PageProps<"/admin/restaurants/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  return <RestaurantDetail id={id} />;
}
