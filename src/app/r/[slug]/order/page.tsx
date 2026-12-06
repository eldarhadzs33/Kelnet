import type { Metadata } from "next";
import { OrderView } from "@/components/customer/order-view";

export const metadata: Metadata = { title: "Vaša posjeta" };

export default async function OrderPage({ params, searchParams }: PageProps<"/r/[slug]/order">) {
  const { slug } = await params;
  const { placed } = await searchParams;
  const value = Array.isArray(placed) ? placed[0] : placed;
  return <OrderView slug={slug} placed={value && /^\d{1,7}$/.test(value) ? value : null} />;
}
