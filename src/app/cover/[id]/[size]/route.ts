import sharp from "sharp";
import { isMbid } from "@/lib/ids";
import { USER_AGENT } from "@/lib/site";

export const maxDuration = 30;
const COVERS = process.env.COVERS_URL ?? "https://coverartarchive.org";

// Width we send: sizes to ask the Cover Art Archive for, best first
const SIZES: Record<string, number[]> = { "160": [250], "320": [500, 250], "640": [1200, 500, 250] };

/** /cover/<release group>/320.webp: a small WebP, kept by the CDN for a year. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; size: string }> }) {
  const { id, size } = await params;
  const width = size.replace(/\.webp$/, "");
  const sources = SIZES[width];
  if (!isMbid(id) || !sources) return new Response(null, { status: 404 });
  let missing = true;
  const end = Date.now() + 7000;
  for (const [i, s] of sources.entries()) {
    // A slow big picture must leave time for the smaller one
    const wait = i < sources.length - 1 ? Math.min(3500, end - Date.now()) : end - Date.now();
    if (wait <= 0) {
      missing = false;
      break;
    }
    const res = await fetch(`${COVERS}/release-group/${id}/front-${s}`, {
      headers: { "User-Agent": USER_AGENT }, cache: "no-store", signal: AbortSignal.timeout(wait),
    }).catch(() => null);
    if (!res?.ok) {
      if (res?.status !== 404) missing = false;
      continue;
    }
    try {
      const image = await sharp(Buffer.from(await res.arrayBuffer())).resize(Number(width), Number(width), { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
      return new Response(new Uint8Array(image), {
        headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=31536000" },
      });
    } catch {
      missing = false;
    }
  }
  return missing
    ? new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } })
    : new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
}
