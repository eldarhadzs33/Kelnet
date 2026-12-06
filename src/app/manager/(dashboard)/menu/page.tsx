import type { Metadata } from "next";
import { MenuEditor } from "@/components/manager/menu-editor";

export const metadata: Metadata = { title: "Meni" };

export default function ManagerMenuPage() {
  return <MenuEditor />;
}
