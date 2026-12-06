import { z } from "zod";

export const cartLineSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(99),
  note: z.string().trim().max(200).optional().nullable(),
});

export const submitOrderSchema = z.object({
  /** Client-generated key that makes retries of the same submission idempotent. */
  idempotencyKey: z.string().uuid(),
  note: z.string().trim().max(300).optional().nullable(),
  items: z.array(cartLineSchema).min(1, "Korpa je prazna.").max(50),
});
export type SubmitOrderInput = z.infer<typeof submitOrderSchema>;

export const staffOrderSchema = z.object({
  tableId: z.string().uuid(),
  note: z.string().trim().max(300).optional().nullable(),
  items: z.array(cartLineSchema).min(1).max(50),
});
export type StaffOrderInput = z.infer<typeof staffOrderSchema>;

export const reasonSchema = z.object({
  reason: z.string().trim().min(3, "Unesite razlog (najmanje 3 znaka).").max(200),
});

export const itemStatusSchema = z.object({
  status: z.enum(["IN_PROGRESS", "READY"]),
});

export const stationActionSchema = z.object({
  station: z.enum(["KITCHEN", "BAR", "WAITER"]),
  action: z.enum(["START", "READY"]),
});
