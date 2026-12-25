import type { Metadata } from "next";
import { ShiftsView } from "@/components/manager/shifts-view";

export const metadata: Metadata = { title: "Smjene i rejoni" };

export default function ManagerShiftsPage() {
  return <ShiftsView />;
}
