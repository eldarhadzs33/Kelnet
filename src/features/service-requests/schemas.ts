import { z } from "zod";

export const callWaiterSchema = z.object({
  reason: z.enum(["ADDITIONAL_ORDER", "MENU_QUESTION", "NEED_HELP", "OTHER"]).default("NEED_HELP"),
  note: z.string().trim().max(200).optional().nullable(),
});
export type CallWaiterInput = z.infer<typeof callWaiterSchema>;

export const billRequestSchema = z.object({
  paymentMethod: z.enum(["CASH", "CARD"]),
});
export type BillRequestInput = z.infer<typeof billRequestSchema>;

export const confirmPaymentSchema = z.object({
  method: z.enum(["CASH", "CARD"]).optional(),
  /** Total the waiter saw on screen – rejected if the bill changed meanwhile. */
  expectedTotalMinor: z.number().int().nonnegative().optional(),
});
export type ConfirmPaymentInput = z.infer<typeof confirmPaymentSchema>;
