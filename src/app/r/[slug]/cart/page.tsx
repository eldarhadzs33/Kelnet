import type { Metadata } from "next";
import { CartView } from "@/components/customer/cart-view";

export const metadata: Metadata = { title: "Korpa" };

export default async function CartPage({ params }: PageProps<"/r/[slug]/cart">) {
  const { slug } = await params;
  return <CartView slug={slug} />;
}
