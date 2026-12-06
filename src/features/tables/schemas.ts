import { z } from "zod";

export const tableSchema = z.object({
  number: z.number().int().min(1).max(999),
  name: z.string().trim().min(1, "Naziv je obavezan.").max(40),
  capacity: z.number().int().min(1).max(50),
  active: z.boolean().default(true),
});
export type TableInput = z.infer<typeof tableSchema>;

export const joinTableSchema = z.object({
  qrToken: z.string().min(10).max(100),
  pin: z
    .string()
    .regex(/^\d{4}$/, "PIN ima 4 cifre.")
    .optional(),
});
