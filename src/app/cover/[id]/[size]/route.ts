// Sends album covers, made smaller.
// Asked by Cover for every picture, and by WhatsApp and others for link previews.
import { after } from "next/server";
import sharp from "sharp";
import { isMbid } from "@/lib/ids";
import { getCover, storeRest, type Found } from "@/server/covers";
import type { Width } from "@/server/stored";

export const maxDuration = 30;

const WIDTHS: Record<string, Width> = { "160.webp": 160, "320.webp": 320, "640.webp": 640 };

/** For link previews: WhatsApp doesn't promise to show WebP, and the page has to name the size before the cover is there. */
const PREVIEW = "preview.jpg";
const toPreview = (cover: Buffer) => sharp(cover).resize(640, 640).flatten({ background: "#fff" }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
/** The site's own picture, for a preview without a cover. */
const instead = (cache: string) => new Response(null, { status: 302, headers: { Location: "/preview-square.png", "Cache-Control": cache } });

/** /cover/<release group>/320.webp: a small WebP, or preview.jpg. The CDN keeps it until the next deployment, server/stored.ts lists what stays longer. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; size: string }> }) {
  const { id, size } = await params;
  const isPreview = size === PREVIEW;
  const width = isPreview ? 640 : WIDTHS[size];
  if (!isMbid(id) || !width) return new Response(null, { status: 404 });
  let found: Found | null;
  try {
    found = await getCover(id, width);
  } catch {
    if (isPreview) return instead("no-store");
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    after(() => storeRest(id)); // also when the right picture is still on its way
  }
  if (!found) {
    const cache = "public, max-age=3600, s-maxage=86400";
    return isPreview ? instead(cache) : new Response(null, { status: 404, headers: { "Cache-Control": cache } });
  }
  return new Response(new Uint8Array(isPreview ? await toPreview(found.image) : found.image), {
    headers: {
      "Content-Type": isPreview ? "image/jpeg" : "image/webp",
      "Cache-Control": found.stopgap ? "public, max-age=60, s-maxage=10" : "public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=31536000",
    },
  });
}
