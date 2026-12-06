import type { Metadata } from "next";
import { ManagerOverview } from "@/components/manager/overview";

export const metadata: Metadata = { title: "Pregled" };

export default function ManagerHome() {
  return <ManagerOverview />;
}
