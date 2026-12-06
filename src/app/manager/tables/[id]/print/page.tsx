import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAreaPage } from "@/server/authorization/context";
import { getPrintableCards } from "@/server/services/table.service";
import { QrCards } from "@/components/manager/qr-cards";
import { AppError } from "@/lib/errors";

export const metadata: Metadata = { title: "QR kartica" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PrintTablePage({ params }: PageProps<"/manager/tables/[id]/print">) {
  const { id } = await params;
  const { ctx } = await requireAreaPage("manager", `/manager/tables/${id}/print`);
  if (!UUID.test(id)) notFound();
  const data = await getPrintableCards(ctx, id).catch((error: unknown) => {
    // Unknown id or a table of another restaurant: same 404.
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  });
  return <QrCards data={data} />;
}
