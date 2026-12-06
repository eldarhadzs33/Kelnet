import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { AppError } from "@/lib/errors";

/**
 * Local persistent file storage for uploaded images (prototype). Files live in UPLOAD_DIR
 * (default storage/uploads) under `<restaurantId>/<uuid>.<ext>` and are served by
 * /api/files/[...path]. Filenames are generated – user input never reaches the filesystem path.
 */
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

const TYPES = {
  jpg: { mime: "image/jpeg", magic: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  png: {
    mime: "image/png",
    magic: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  webp: {
    mime: "image/webp",
    magic: (b: Buffer) =>
      b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP",
  },
} as const;
type Ext = keyof typeof TYPES;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const FILE_RE = new RegExp(`^${UUID}\\.(jpg|png|webp)$`);
const DIR_RE = new RegExp(`^${UUID}$`);

export function uploadRoot(): string {
  // Runtime-configured directory: keep it out of output file tracing.
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.UPLOAD_DIR ?? "storage/uploads");
}

export function detectImageType(buffer: Buffer): Ext | null {
  for (const [ext, t] of Object.entries(TYPES) as [Ext, (typeof TYPES)[Ext]][]) {
    if (buffer.length >= 12 && t.magic(buffer)) return ext;
  }
  return null;
}

export async function saveImage(restaurantId: string, file: File): Promise<string> {
  if (!DIR_RE.test(restaurantId)) throw new AppError("BAD_REQUEST", "Neispravan objekat.");
  if (file.size === 0) throw new AppError("VALIDATION", "Datoteka je prazna.");
  if (file.size > MAX_UPLOAD_BYTES) throw new AppError("VALIDATION", "Slika je prevelika (najviše 3 MB).");
  const buffer = Buffer.from(await file.arrayBuffer());
  const ext = detectImageType(buffer);
  if (!ext) throw new AppError("VALIDATION", "Dozvoljeni formati su JPG, PNG i WebP.");

  const dir = path.join(/*turbopackIgnore: true*/ uploadRoot(), restaurantId);
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  await writeFile(path.join(/*turbopackIgnore: true*/ dir, name), buffer, { flag: "wx" });
  return `/api/files/${restaurantId}/${name}`;
}

/** Resolve a served path safely; returns null for anything that is not a generated file name. */
export async function readStoredFile(segments: string[]) {
  if (segments.length !== 2) return null;
  const [dir, file] = segments as [string, string];
  if (!DIR_RE.test(dir) || !FILE_RE.test(file)) return null;
  const root = uploadRoot();
  const full = path.resolve(/*turbopackIgnore: true*/ root, dir, file);
  if (!full.startsWith(root + path.sep)) return null;
  try {
    const data = await readFile(full);
    const ext = file.split(".").pop() as Ext;
    return { data, mime: TYPES[ext].mime };
  } catch {
    return null;
  }
}
