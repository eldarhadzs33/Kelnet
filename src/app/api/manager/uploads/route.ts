import { AppError } from "@/lib/errors";
import { staffRoute } from "@/server/http/handler";
import { rateLimit } from "@/server/rate-limit";
import { MAX_UPLOAD_BYTES, saveImage } from "@/server/services/storage.service";

/** Image upload (multipart field "file"). Type is verified by magic bytes, size ≤ 3 MB. */
export const POST = staffRoute({ area: "manager" }, async ({ req, ctx }) => {
  rateLimit(`upload:${ctx.userId}`, 30, 60_000);
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_UPLOAD_BYTES + 64 * 1024) throw new AppError("VALIDATION", "Slika je prevelika (najviše 3 MB).");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new AppError("VALIDATION", "Odaberite sliku.");
  return { url: await saveImage(ctx.restaurantId, file) };
});
