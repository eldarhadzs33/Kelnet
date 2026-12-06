import type { Metadata } from "next";
import { StaffView } from "@/components/manager/staff-view";

export const metadata: Metadata = { title: "Osoblje" };

export default function ManagerStaffPage() {
  return <StaffView />;
}
