import { NextRequest, NextResponse } from "next/server";
import { knownIds } from "@/server/known";
import { getAlbum, getArtist, getBio, getCredits, getMembers, getSimilar, getTopTracks } from "@/server/music";
import { idle } from "@/server/musicbrainz";

export const maxDuration = 300;
const BUDGET = 270_000;

const HOUR = 60 * 60 * 1000;
const RUNS = 20; // four a night, so once around the list in five nights. A run manages about 85 albums.

/**
 * Vercel calls this four times a night, two hours apart (see vercel.json), so two runs never
 * overlap. It loads every artist and album of the ID list into the cache, one after another
 * through the normal queue of one request per second. Each run starts a twentieth further
 * on; pages that are still fresh take no request, so it gets on to the next ones quickly.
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
  // Runs start at 1, 3, 5 and 7 h UTC, at any minute of that hour
  const run = (Math.floor(start / (24 * HOUR)) * 4 + Math.min(3, Math.floor(new Date(start).getUTCHours() / 2))) % RUNS;
  const first = Math.floor((run / RUNS) * jobs.length);
  let done = 0;
  let failed = 0;
  for (let i = 0; i < jobs.length && Date.now() - start < BUDGET; i++) {
    await jobs[(first + i) % jobs.length]!().then(() => done++, () => failed++);
    await idle(); // refreshes of old entries run in the background
  }
  const result = { first, done, failed, total: jobs.length, seconds: Math.round((Date.now() - start) / 1000) };
  console.log("Nightly loading:", JSON.stringify(result));
  return NextResponse.json(result);
}
