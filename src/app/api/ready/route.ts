// Says whether a page can be loaded in advance without asking any other service.
// Asked by lib/ahead.ts when the mouse rests on a link.
import { NextRequest, NextResponse } from "next/server";
import { isMbid } from "@/lib/ids";
import { isCached } from "@/server/cache";
import { coloursOf } from "@/server/colours";
import { byline, getAlbum, getArtist, getBio, getCredits, getMembers, getSimilar, getTopTracks } from "@/server/music";
import { getPerson, linkable } from "@/server/people";
import { getPlayable, songList } from "@/server/spotify";

/** Everything a page asks MusicBrainz and the others for. */
const needs: Record<string, (id: string) => Promise<unknown>> = {
  async artist(id) {
    const artist = await getArtist(id);
    if (!artist) return null;
    const songs = getTopTracks(id).then((list) => getPlayable(artist.name, songList(list)));
    await Promise.all([songs, getSimilar(id), artist.wikidata && getBio(artist.wikidata), coloursOf((artist.albums.length ? artist.albums : artist.eps).map((a) => a.id))]);
    return artist;
  },
  async album(id) {
    const [album, credits] = await Promise.all([getAlbum(id), getCredits(id)]);
    if (!album) return null;
    await Promise.all([
      ...album.artists.map((a) => getMembers(a.id)), coloursOf([id]),
      getPlayable(byline(album), songList(album.tracks.map((t) => ({ title: t.title, album: album.title })))),
      credits?.people.length && linkable(id, credits.people.map((p) => p.id)),
    ]);
    return album;
  },
  person: (id) => getPerson(id, Date.now() + 5000),
};

/** ?kind=album&id=…: whether that page can be loaded in advance without asking any other service. */
export async function GET(req: NextRequest) {
  const { kind = "", id = "" } = Object.fromEntries(req.nextUrl.searchParams);
  const load = Object.hasOwn(needs, kind) && isMbid(id) ? needs[kind] : undefined;
  return NextResponse.json({ ready: load ? await isCached(() => load(id)) : false }, { headers: { "Cache-Control": "no-store" } });
}
