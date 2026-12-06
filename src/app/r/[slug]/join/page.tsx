import type { Metadata } from "next";
import { JoinView } from "@/components/customer/join-view";

export const metadata: Metadata = { title: "PIN stola" };

export default async function JoinPage({ params, searchParams }: PageProps<"/r/[slug]/join">) {
  const { slug } = await params;
  const { t } = await searchParams;
  return <JoinView slug={slug} qrToken={(Array.isArray(t) ? t[0] : t) ?? null} />;
}
