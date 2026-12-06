import type { Metadata } from "next";
import { requireAreaPage } from "@/server/authorization/context";
import { getPrintableCards } from "@/server/services/table.service";
import { QrCards } from "@/components/manager/qr-cards";

export const metadata: Metadata = { title: "QR kartice" };

export default async function PrintAllTablesPage() {
  const { ctx } = await requireAreaPage("manager", "/manager/tables/print");
  return <QrCards data={await getPrintableCards(ctx)} />;
}
