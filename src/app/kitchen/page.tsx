import type { Metadata } from "next";
import { requireAreaPage } from "@/server/authorization/context";
import { StaffHeader } from "@/components/staff/staff-header";
import { ModuleDisabled } from "@/components/shared/feedback";
import { PreparationBoard } from "@/components/preparation/preparation-board";

export const metadata: Metadata = { title: "Kuhinja" };

export default async function KitchenPage() {
  const { ctx, moduleEnabled } = await requireAreaPage("kitchen", "/kitchen");
  return (
    <div className="min-h-dvh bg-[#121614] text-white">
      <StaffHeader ctx={ctx} current="kitchen" title="Kuhinja" dark />
      {moduleEnabled ? (
        <PreparationBoard station="kitchen" />
      ) : (
        <ModuleDisabled name="Kuhinjski modul" className="[&_p]:text-white/70" />
      )}
    </div>
  );
}
