import { requireAreaPage } from "@/server/authorization/context";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { canAccessArea } from "@/features/auth/permissions";
import { ROLE_LABEL } from "@/lib/labels";

/** Manager area: role MANAGER of the current restaurant (re-validated against the DB). */
export default async function ManagerLayout({ children }: LayoutProps<"/manager">) {
  const { ctx } = await requireAreaPage("manager", "/manager");
  const operations = (["waiter", "kitchen", "bar"] as const).filter((a) => canAccessArea(ctx.role, a, ctx.modules));
  return (
    <DashboardShell
      variant="manager"
      title="SmartOrder"
      subtitle={ctx.restaurant.name}
      user={{ name: ctx.name, role: ROLE_LABEL[ctx.role] }}
      operations={[...operations]}
    >
      {children}
    </DashboardShell>
  );
}
