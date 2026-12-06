/**
 * One-time download of freely licensed food & drink photos for the demo menu from the
 * Wikimedia Commons public API. Images are stored locally in public/images/products/ so the demo
 * runs fully offline; attribution is written to public/images/products/CREDITS.md.
 *
 * Usage:
 *   npm run images:fetch                 # fetch missing images
 *   npm run images:fetch -- --force      # re-fetch everything
 *   npm run images:fetch -- --only=tea,cola
 */
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { IMAGE_SOURCES } from "../prisma/seed/data";

const OUT_DIR = path.resolve("public/images/products");
const CREDITS_JSON = path.join(OUT_DIR, "credits.json");
const UA = "SmartOrderDemoImageFetcher/1.0 (local development prototype)";
const ALLOWED_LICENSES = /^(CC0|Public domain|CC BY(-SA)? [1-4]\.0|CC BY(-SA)? 2\.[05]|CC BY(-SA)? 3\.0)/i;

/** Hand-picked Commons file titles for keys where search results were poor. */
const OVERRIDES: Record<string, string> = {
  beer: "File:Beer and pizza on display in a restaurant on a rustic table with focus on the glass of beer.jpg",
  "orange-juice": "File:Orange juice without any fruits.jpg",
  "orange-soda":
    "File:Photograph of orange soft drink served within a glass in India, taken by Yogabrata Chakraborty, on August 18, 2023.jpg",
  "mineral-water": "File:Glass of water ouside.jpg",
  rakija: "File:Šljivovica (Serbian Slivovitz).jpg",
  hookah: "File:Hookah Pipes at a Hookah lounge by Don Ramey Logan.jpg",
  "hookah-2": "File:Flickr - DavidDennisPhotos.com - Hookah-Shisha Pipes.jpg",
  "hookah-3": "File:Gili Trawangan (island), Hookah at night, Indonesia.jpg",
};

interface Credit {
  key: string;
  title: string;
  author: string;
  license: string;
  source: string;
}

const args = process.argv.slice(2);
const force = args.includes("--force");
const only = args
  .find((a) => a.startsWith("--only="))
  ?.slice(7)
  .split(",");
const offset = Number(args.find((a) => a.startsWith("--pick="))?.slice(7) ?? 0);

const stripHtml = (s: string | undefined) =>
  (s ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET with retries: honours HTTP 429 Retry-After with exponential backoff. */
async function politeFetch(url: string, attempt = 0): Promise<Response> {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if ((res.status === 429 || res.status >= 500) && attempt < 6) {
    const retryAfter = Number(res.headers.get("retry-after")) || 0;
    const wait = Math.max(retryAfter * 1000, 2000 * 2 ** attempt);
    console.log(`  … ${res.status}, waiting ${Math.round(wait / 1000)}s`);
    await sleep(wait);
    return politeFetch(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

async function api(params: Record<string, string>) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  for (const [k, v] of Object.entries({ format: "json", origin: "*", ...params })) url.searchParams.set(k, v);
  const res = await politeFetch(url.toString());
  return res.json() as Promise<{
    query?: {
      pages?: Record<
        string,
        {
          title: string;
          index?: number;
          imageinfo?: {
            width: number;
            height: number;
            thumburl?: string;
            descriptionurl: string;
            extmetadata?: Record<string, { value: string }>;
          }[];
        }
      >;
    };
  }>;
}

async function candidates(key: string, query: string) {
  const common = { prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: "960" };
  const data = OVERRIDES[key]
    ? await api({ action: "query", titles: OVERRIDES[key]!, ...common })
    : await api({
        action: "query",
        generator: "search",
        gsrsearch: `${query} filemime:image/jpeg`,
        gsrnamespace: "6",
        gsrlimit: "25",
        ...common,
      });
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return pages
    .map((p) => {
      const ii = p.imageinfo?.[0];
      if (!ii?.thumburl) return null;
      const meta = ii.extmetadata ?? {};
      const license = stripHtml(meta.LicenseShortName?.value);
      const ratio = ii.width / ii.height;
      return {
        title: p.title,
        url: ii.thumburl,
        width: ii.width,
        ratio,
        license,
        author: stripHtml(meta.Artist?.value) || "Unknown",
        source: ii.descriptionurl,
        index: p.index ?? 0,
      };
    })
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .filter(
      (c) =>
        OVERRIDES[key] || (ALLOWED_LICENSES.test(c.license) && c.width >= 800 && c.ratio >= 0.95 && c.ratio <= 2.1),
    );
}

async function exists(file: string) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const credits: Record<string, Credit> = JSON.parse(await readFile(CREDITS_JSON, "utf8").catch(() => "{}"));
  const keys = Object.keys(IMAGE_SOURCES).filter((k) => !only || only.includes(k));

  for (const key of keys) {
    const file = path.join(OUT_DIR, `${key}.jpg`);
    if (!force && !only && (await exists(file))) continue;
    try {
      const list = await candidates(key, IMAGE_SOURCES[key]!);
      const pick = list[Math.min(offset, list.length - 1)];
      if (!pick) {
        console.warn(`✗ ${key}: no suitable image found`);
        continue;
      }
      const res = await politeFetch(pick.url);
      const input = Buffer.from(await res.arrayBuffer());
      // Normalise to a 4:3 crop, 960px wide, progressive JPEG (~100 KB).
      await sharp(input)
        .resize(960, 720, { fit: "cover", position: "attention" })
        .jpeg({ quality: 78, progressive: true, mozjpeg: true })
        .toFile(file);
      credits[key] = {
        key,
        title: pick.title.replace(/^File:/, ""),
        author: pick.author,
        license: pick.license,
        source: pick.source,
      };
      console.log(`✓ ${key}: ${pick.title} (${pick.license})`);
    } catch (error) {
      console.warn(`✗ ${key}: ${(error as Error).message}`);
    }
    await sleep(2500);
  }

  await writeFile(CREDITS_JSON, JSON.stringify(credits, null, 2) + "\n");
  const rows = Object.values(credits)
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((c) => `| ${c.key}.jpg | [${c.title}](${c.source}) | ${c.author.replace(/\|/g, "/")} | ${c.license} |`);
  await writeFile(
    path.join(OUT_DIR, "CREDITS.md"),
    [
      "# Product photo credits",
      "",
      "Demo photos downloaded once from [Wikimedia Commons](https://commons.wikimedia.org) and stored locally",
      "(resized/cropped to 960×720). Each image remains under its original license listed below.",
      "",
      "| File | Source | Author | License |",
      "| --- | --- | --- | --- |",
      ...rows,
      "",
    ].join("\n"),
  );
  console.log(`\nDone. ${Object.keys(credits).length} images credited.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
