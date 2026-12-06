"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";

export interface LoginState {
  error?: string;
  email?: string;
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");
  if (!email || !password) return { error: "Unesite email i lozinku.", email };
  try {
    await signIn("credentials", { email, password, redirect: false });
  } catch (error) {
    if (error instanceof AuthError) {
      const code = (error as AuthError & { code?: string }).code;
      return {
        email,
        error:
          code === "rate_limited"
            ? "Previše neuspjelih pokušaja. Pokušajte ponovo za nekoliko minuta."
            : "Pogrešan email ili lozinka, ili je nalog deaktiviran.",
      };
    }
    throw error;
  }
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "";
  redirect(`/app${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ""}`);
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
