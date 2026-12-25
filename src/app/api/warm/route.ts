import { NextRequest, NextResponse } from "next/server";
import { knownIds } from "@/server/known";
import { getAlbum, getArtist, getBio, getCredits, getMembers, getSimilar, getTopTracks } from "@/server/music";
import { idle } from "@/server/musicbrainz";

export const maxDuration = 300;
const BUDGET = 270_000;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Vercel calls this once a night (see vercel.json). It loads popular pages into the cache,
 * one after another through the normal queue. Every night starts at another point of the
 * list; pages that are still fresh take no request.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "not allowed" }, { status: 401 });

  const start = Date.now();
  const { artists, albums } = knownIds();
  const jobs = [
    ...artists.map((id) => async () => {
      const artist = await getArtist(id);
      await Promise.all([getTopTracks(id), getSimilar(id), artist?.wikidata && getBio(artist.wikidata)]);
    }),
    ...albums.map((id) => async () => {
      const [album] = await Promise.all([getAlbum(id), getCredits(id)]);
      await Promise.all((album?.artists ?? []).map((a) => getMembers(a.id)));
    }),
  ];
  const nights = 12;
  const first = Math.floor(((Math.floor(start / DAY) % nights) / nights) * jobs.length);
  let done = 0;
  let failed = 0;
  for (let i = 0; i < jobs.length && Date.now() - start < BUDGET; i++) {
    await jobs[(first + i) % jobs.length]!().then(() => done++, () => failed++);
    await idle(); // refreshes of old entries run in the background
  }
  return NextResponse.json({ done, failed, total: jobs.length, seconds: Math.round((Date.now() - start) / 1000) });
}
