import { z } from "zod";

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Boja mora biti u formatu #RRGGBB.");

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Naziv je obavezan.").max(60),
  description: z.string().trim().max(200).optional().nullable(),
  active: z.boolean().default(true),
});
export type CategoryInput = z.infer<typeof categorySchema>;

export const reorderSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(200) });

export const productSchema = z.object({
  categoryId: z.string().uuid("Odaberite kategoriju."),
  name: z.string().trim().min(2, "Naziv je obavezan.").max(80),
  description: z.string().trim().max(400).optional().nullable(),
  priceMinor: z
    .number()
    .int("Cijena mora biti cijeli broj feninga.")
    .min(0, "Cijena ne može biti negativna.")
    .max(1_000_000, "Cijena je prevelika."),
  station: z.enum(["KITCHEN", "BAR", "WAITER"]),
  available: z.boolean().default(true),
  popular: z.boolean().default(false),
  imageUrl: z
    .string()
    .max(300)
    .regex(/^\/(images|api\/files)\//, "Neispravna putanja slike.")
    .optional()
    .nullable(),
});
export type ProductInput = z.infer<typeof productSchema>;

export const availabilitySchema = z.object({ available: z.boolean() });

export { hexColor };
