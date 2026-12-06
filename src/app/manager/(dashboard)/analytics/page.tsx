import type { Metadata } from "next";
import { AnalyticsView } from "@/components/manager/analytics-view";

export const metadata: Metadata = { title: "Analitika" };

export default function ManagerAnalyticsPage() {
  return <AnalyticsView />;
}
