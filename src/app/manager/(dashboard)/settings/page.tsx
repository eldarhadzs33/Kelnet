import type { Metadata } from "next";
import { SettingsView } from "@/components/manager/settings-view";

export const metadata: Metadata = { title: "Postavke" };

export default function ManagerSettingsPage() {
  return <SettingsView />;
}
