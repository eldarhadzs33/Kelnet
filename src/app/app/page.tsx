import { redirect } from "next/navigation";
import { getAuthContext, homeFor } from "@/server/authorization/context";

/** Post-login router: sends each role to its own workspace (or the requested page). */
export default async function AppRouterPage({ searchParams }: PageProps<"/app">) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");
  const { next } = await searchParams;
  const home = homeFor(ctx);
  const target = typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : null;
  // Only honour `next` inside the user's own area; the area layouts re-check access anyway.
  redirect(target && target.split("/")[1] === home.split("/")[1] ? target : home);
}
