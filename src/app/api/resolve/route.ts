import { NextRequest, NextResponse } from "next/server";
import { isSpotifyId } from "@/lib/ids";
import { inTime } from "@/server/cache";
import { knownArtist } from "@/server/known";
import { fromSpotifyId, getArtist } from "@/server/music";

export const maxDuration = 60;

/** Turns a Spotify ID from an old favourite into a MusicBrainz ID. */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const kind = params.get("kind") === "album" ? "album" : "artist";
  const id = params.get("id") ?? "";
  if (!isSpotifyId(id)) return NextResponse.json({ error: "not a Spotify ID" }, { status: 400 });
  try {
    const mbid = await inTime(fromSpotifyId(kind, id, params.get("title") ?? ""));
    if (!mbid) return NextResponse.json({ id: null });
    const cover = kind === "album" ? mbid : knownArtist(mbid)?.cover ?? (await inTime(getArtist(mbid)).catch(() => null))?.albums.at(-1)?.id;
    return NextResponse.json({ id: mbid, cover }, { headers: { "Cache-Control": "public, s-maxage=604800" } });
  } catch {
    return NextResponse.json({ error: "busy" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
