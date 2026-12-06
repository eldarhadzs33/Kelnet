import { z } from "zod";

export const STAFF_ROLES = ["MANAGER", "WAITER", "KITCHEN", "BAR"] as const;

export const createStaffSchema = z.object({
  name: z.string().trim().min(2, "Ime je obavezno.").max(80),
  email: z.string().trim().toLowerCase().email("Unesite ispravan email."),
  phone: z.string().trim().max(40).optional().nullable(),
  role: z.enum(STAFF_ROLES),
  password: z.string().min(8, "Lozinka mora imati najmanje 8 znakova.").max(100),
});
export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(40).optional().nullable(),
  role: z.enum(STAFF_ROLES),
  active: z.boolean(),
});
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

export const resetPasswordSchema = z.object({
  password: z.string().min(8, "Lozinka mora imati najmanje 8 znakova.").max(100),
});
