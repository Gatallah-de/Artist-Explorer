import { NextRequest, NextResponse } from "next/server";
import { inTime } from "@/server/cache";
import { search, suggest, type Ranked } from "@/server/search";

export const maxDuration = 30;

function answer(artists: Ranked, albums: Ranked) {
  // The group with the best match comes first
  const first = albums.top > artists.top ? "album" : "artist";
  return { artists: artists.hits.slice(0, first === "artist" ? 4 : 3), albums: albums.hits.slice(0, 6), first };
}

/** ?q=… finds artists and albums. With known=1 it answers at once from the built-in list. */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const q = (params.get("q") ?? "").trim();
  const known = q.length < 2 ? answer({ hits: [], top: 0 }, { hits: [], top: 0 }) : answer(suggest("artist", q), suggest("album", q));
  const headers = { "Cache-Control": "public, max-age=300, s-maxage=86400" };
  if (params.get("known") || q.length < 2) return NextResponse.json(known, { headers });
  try {
    const [artists, albums] = await inTime(Promise.all([search("artist", q), search("album", q)]));
    return NextResponse.json(answer(artists, albums), { headers: artists.rough || albums.rough ? { "Cache-Control": "no-store" } : headers });
  } catch {
    return NextResponse.json(known, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
