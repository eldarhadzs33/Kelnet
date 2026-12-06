import "server-only";

/**
 * Demo conveniences (credentials on the landing/login page, QR previews) are shown only in
 * development, or when DEMO_MODE=true is set explicitly for a local network demo.
 * Never set DEMO_MODE in a real production deployment.
 */
export function isDemoMode(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.DEMO_MODE === "true";
}

export const DEMO_ACCOUNTS = [
  { role: "Super admin", place: "Platforma", email: "admin@smartorder.test", area: "/admin" },
  { role: "Menadžer", place: "Café Central", email: "manager@central.test", area: "/manager" },
  { role: "Konobar", place: "Café Central", email: "waiter@central.test", area: "/waiter" },
  { role: "Kuhinja", place: "Café Central", email: "kitchen@central.test", area: "/kitchen" },
  { role: "Šank", place: "Café Central", email: "bar@central.test", area: "/bar" },
  { role: "Menadžer", place: "Urban Lounge", email: "manager@urban.test", area: "/manager" },
  { role: "Konobar", place: "Urban Lounge", email: "waiter@urban.test", area: "/waiter" },
] as const;

export const DEMO_PASSWORD = "SmartOrder123!";
