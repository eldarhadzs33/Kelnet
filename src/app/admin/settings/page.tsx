import type { Metadata } from "next";
import { PlatformSettingsView } from "@/components/admin/platform-settings";

export const metadata: Metadata = { title: "Postavke platforme" };

export default function AdminSettingsPage() {
  return <PlatformSettingsView />;
}
