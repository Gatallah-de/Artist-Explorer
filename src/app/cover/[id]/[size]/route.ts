import { after } from "next/server";
import { isMbid } from "@/lib/ids";
import { getCover, storeRest, type Found } from "@/server/covers";
import type { Width } from "@/server/stored";

export const maxDuration = 30;

const WIDTHS: Record<string, Width> = { "160.webp": 160, "320.webp": 320, "640.webp": 640 };

/** /cover/<release group>/320.webp: a small WebP. The CDN keeps it until the next deployment, server/stored.ts lists what stays longer. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; size: string }> }) {
  const { id, size } = await params;
  const width = WIDTHS[size];
  if (!isMbid(id) || !width) return new Response(null, { status: 404 });
  let found: Found | null;
  try {
    found = await getCover(id, width);
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    after(() => storeRest(id)); // also when the right picture is still on its way
  }
  if (!found) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
  return new Response(new Uint8Array(found.image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": found.stopgap ? "public, max-age=60, s-maxage=10" : "public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=31536000",
    },
  });
}
