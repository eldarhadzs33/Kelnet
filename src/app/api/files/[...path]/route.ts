import type { NextRequest } from "next/server";
import { readStoredFile } from "@/server/services/storage.service";

/** Serves uploaded images from local storage. Only generated file names are accepted. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/files/[...path]">) {
  const { path } = await ctx.params;
  const file = await readStoredFile(path);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mime,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
