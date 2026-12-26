// Searches artists and albums.
// Asked by Search while someone types.
import { NextRequest, NextResponse } from "next/server";
import { answer } from "@/lib/find";
import { inTime } from "@/server/cache";
import { search, suggest } from "@/server/search";

export const maxDuration = 30;

/** ?q=… finds artists and albums. */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  const known = q.length < 2 ? answer({ hits: [], top: 0 }, { hits: [], top: 0 }) : answer(suggest("artist", q), suggest("album", q));
  const headers = { "Cache-Control": "public, max-age=300, s-maxage=86400" };
  if (q.length < 2) return NextResponse.json(known, { headers });
  try {
    const [artists, albums] = await inTime(Promise.all([search("artist", q), search("album", q)]));
    return NextResponse.json(answer(artists, albums), { headers: artists.rough || albums.rough ? { "Cache-Control": "no-store" } : headers });
  } catch {
    return NextResponse.json(known, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
