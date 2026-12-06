import { AppError } from "@/lib/errors";
import { adminRoute, parseId } from "@/server/http/handler";
import { db } from "@/server/db";
import { saveImage } from "@/server/services/storage.service";

/** Upload a logo for a restaurant (super admin branding). Returns the stored URL. */
export const POST = adminRoute<{ id: string }>(async ({ req, params }) => {
  const id = parseId(params.id, "Objekat");
  const restaurant = await db.restaurant.findUnique({ where: { id }, select: { id: true } });
  if (!restaurant) throw new AppError("NOT_FOUND", "Objekat nije pronađen.");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new AppError("VALIDATION", "Odaberite sliku.");
  return { url: await saveImage(id, file) };
});
