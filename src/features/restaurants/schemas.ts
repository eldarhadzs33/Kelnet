import { z } from "zod";
import { hexColor } from "@/features/menu/schemas";
import { TIME_24H } from "@/lib/time";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const openingHoursSchema = z
  .array(
    z.object({
      day: z.number().int().min(0).max(6),
      open: z.string().regex(TIME_24H),
      close: z.string().regex(TIME_24H),
      closed: z.boolean(),
    }),
  )
  .length(7);
export type OpeningHours = z.infer<typeof openingHoursSchema>;

export const restaurantSettingsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: optionalText(300),
  logoUrl: z
    .string()
    .max(300)
    .regex(/^\/(logos|images|api\/files)\//)
    .optional()
    .nullable(),
  primaryColor: hexColor,
  accentColor: hexColor,
  address: optionalText(150),
  phone: optionalText(40),
  email: z
    .union([z.string().trim().email().max(120), z.literal("")])
    .optional()
    .nullable(),
  openingHours: openingHoursSchema,
  currencyLabel: z.string().trim().min(1).max(5),
  orderingEnabled: z.boolean(),
  requireWaiterOpen: z.boolean(),
  requireTablePin: z.boolean(),
  customerSessionTtlMinutes: z
    .number()
    .int()
    .min(15)
    .max(24 * 60),
  maxItemQuantity: z.number().int().min(1).max(99),
  maxOrderValueMinor: z.number().int().min(1000).max(10_000_000),
  maxPendingOrdersPerSession: z.number().int().min(1).max(20),
  serviceRequestCooldownSeconds: z.number().int().min(0).max(3600),
});
export type RestaurantSettingsInput = z.infer<typeof restaurantSettingsSchema>;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Slug mora imati najmanje 3 znaka.")
  .max(40)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Dozvoljena su mala slova, brojevi i crtice.");

export const createRestaurantSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slugSchema,
  businessType: optionalText(60),
  city: optionalText(60),
  primaryColor: hexColor.default("#059669"),
  kitchenEnabled: z.boolean().default(false),
  barEnabled: z.boolean().default(false),
  monthlyPriceMinor: z.number().int().min(0).max(1_000_000),
  trialDays: z.number().int().min(0).max(365),
  manager: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8, "Lozinka mora imati najmanje 8 znakova.").max(100),
  }),
});
export type CreateRestaurantInput = z.infer<typeof createRestaurantSchema>;

export const updateRestaurantSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slugSchema,
  businessType: optionalText(60),
  city: optionalText(60),
  status: z.enum(["ACTIVE", "INACTIVE"]),
  primaryColor: hexColor,
  accentColor: hexColor,
  logoUrl: z
    .string()
    .max(300)
    .regex(/^\/(logos|images|api\/files)\//)
    .optional()
    .nullable(),
});
export type UpdateRestaurantInput = z.infer<typeof updateRestaurantSchema>;

export const moduleToggleSchema = z.object({
  module: z.enum([
    "CORE_ORDERING",
    "KITCHEN_DISPLAY",
    "BAR_DISPLAY",
    "RESERVATIONS",
    "ADVANCED_ANALYTICS",
    "MULTILINGUAL_MENU",
    "PROMOTIONS",
    "FLOOR_PLAN",
    "CUSTOMER_FEEDBACK",
  ]),
  enabled: z.boolean(),
});

export const subscriptionSchema = z.object({
  monthlyPriceMinor: z.number().int().min(0).max(1_000_000),
  status: z.enum(["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED", "EXPIRED"]),
  startDate: z.coerce.date(),
  expiresAt: z.coerce.date(),
  trialEndsAt: z.coerce.date().optional().nullable(),
  notes: optionalText(1000),
});
export type SubscriptionInput = z.infer<typeof subscriptionSchema>;

export const platformSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(60),
  supportEmail: z
    .union([z.string().trim().email(), z.literal("")])
    .optional()
    .nullable(),
  defaultMonthlyPriceMinor: z.number().int().min(0).max(1_000_000),
  defaultTrialDays: z.number().int().min(0).max(365),
});
