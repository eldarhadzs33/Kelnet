import type { Metadata } from "next";
import { TablesView } from "@/components/manager/tables-view";

export const metadata: Metadata = { title: "Stolovi i QR" };

export default function ManagerTablesPage() {
  return <TablesView />;
}
