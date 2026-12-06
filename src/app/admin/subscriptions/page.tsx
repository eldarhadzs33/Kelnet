import type { Metadata } from "next";
import { SubscriptionsView } from "@/components/admin/subscriptions-view";

export const metadata: Metadata = { title: "Pretplate" };

export default function AdminSubscriptionsPage() {
  return <SubscriptionsView />;
}
