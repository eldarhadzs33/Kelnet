import type { Metadata } from "next";
import { requireAreaPage } from "@/server/authorization/context";
import { StaffHeader } from "@/components/staff/staff-header";
import { ModuleDisabled } from "@/components/shared/feedback";
import { PreparationBoard } from "@/components/preparation/preparation-board";

export const metadata: Metadata = { title: "Šank" };

export default async function BarPage() {
  const { ctx, moduleEnabled } = await requireAreaPage("bar", "/bar");
  return (
    <div className="min-h-dvh bg-[#121614] text-white">
      <StaffHeader ctx={ctx} current="bar" title="Šank" dark />
      {moduleEnabled ? (
        <PreparationBoard station="bar" />
      ) : (
        <ModuleDisabled name="Modul šanka" className="[&_p]:text-white/70" />
      )}
    </div>
  );
}
