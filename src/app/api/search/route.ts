import { NextRequest, NextResponse } from "next/server";
import { inTime } from "@/server/cache";
import { search } from "@/server/music";
import { searchKnown } from "@/server/known";

export const maxDuration = 30;

/** ?type=artist|album&q=…  With known=1 it answers at once from the built-in list. */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const kind = params.get("type") === "album" ? "album" : "artist";
  const q = (params.get("q") ?? "").trim();
  if (q.length < 2) return NextResponse.json({ items: [] });
  const known = searchKnown(kind, q);
  const headers = { "Cache-Control": "public, max-age=300, s-maxage=86400" };
  if (params.get("known")) return NextResponse.json({ items: known }, { headers });
  try {
    const ids = new Set(known.map((h) => h.id));
    const items = [...known, ...(await inTime(search(kind, q))).filter((h) => !ids.has(h.id))].slice(0, 8);
    return NextResponse.json({ items }, { headers });
  } catch {
    return NextResponse.json({ items: known, error: "busy" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
