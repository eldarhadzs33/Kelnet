import { requireAdminPage } from "@/server/authorization/context";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ROLE_LABEL } from "@/lib/labels";

/** Platform administration: SUPER_ADMIN only (re-validated against the DB on every request). */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const ctx = await requireAdminPage("/admin");
  return (
    <DashboardShell
      variant="admin"
      title="SmartOrder"
      subtitle="Administracija"
      user={{ name: ctx.name, role: ROLE_LABEL[ctx.role] }}
    >
      {children}
    </DashboardShell>
  );
}
