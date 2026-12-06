import type { Metadata } from "next";
import { OrdersView } from "@/components/manager/orders-view";

export const metadata: Metadata = { title: "Narudžbe" };

export default function ManagerOrdersPage() {
  return <OrdersView />;
}
