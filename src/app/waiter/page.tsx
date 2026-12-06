import type { Metadata } from "next";
import { requireAreaPage } from "@/server/authorization/context";
import { StaffHeader } from "@/components/staff/staff-header";
import { ModuleDisabled } from "@/components/shared/feedback";
import { WaiterDashboard } from "@/components/waiter/waiter-dashboard";

export const metadata: Metadata = { title: "Konobar" };

export default async function WaiterPage() {
  const { ctx, moduleEnabled } = await requireAreaPage("waiter", "/waiter");
  return (
    <div className="min-h-dvh">
      <StaffHeader ctx={ctx} current="waiter" title="Konobar" />
      {moduleEnabled ? (
        <WaiterDashboard />
      ) : (
        <ModuleDisabled
          name="Modul naručivanja"
          description="QR naručivanje i konobarski pregled nisu uključeni za vaš objekat. Za aktivaciju kontaktirajte SmartOrder administratora."
        />
      )}
    </div>
  );
}
