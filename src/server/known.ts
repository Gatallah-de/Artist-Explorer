import "server-only";
import data from "@/data/known.json";
import seeds from "@/data/seeds.json";
import { plain, type Kind } from "@/lib/ids";

type ArtistRow = [name: string, spotify: string[]];
type AlbumRow = [title: string, artist: string, artistId: string, spotify: string[]];
const artists = data.artists as unknown as Record<string, ArtistRow>;
const albums = data.albums as unknown as Record<string, AlbumRow>;

const fromSpotify = new Map<string, string>();
for (const [id, row] of Object.entries(artists)) for (const s of row[1]) fromSpotify.set(`artist:${s}`, id);
for (const [id, row] of Object.entries(albums)) for (const s of row[3]) fromSpotify.set(`album:${s}`, id);

export const SEEDS = seeds;
export const knownMbid = (kind: Kind, spotifyId: string) => fromSpotify.get(`${kind}:${spotifyId}`);
export const knownArtist = (id: string) => artists[id] && { title: artists[id][0], cover: seeds.find((s) => s.id === id)?.cover };
export const knownAlbum = (id: string) => albums[id] && { title: albums[id][0], sub: albums[id][1], cover: id };
export const knownIds = () => ({ artists: Object.keys(artists), albums: Object.keys(albums) });

export type Hit = { id: string; title: string; sub?: string; cover?: string };

const artistRows = Object.entries(artists).map(([id, [name]]) => ({ id, name, key: plain(name) }));
const albumRows = Object.entries(albums).map(([id, [title, artist]]) => ({ id, title, artist, key: plain(title), all: ` ${plain(title)} ${plain(artist)}` }));

/** Instant answers for well-known names, before MusicBrainz has replied. */
export function searchKnown(kind: Kind, query: string): Hit[] {
  const q = plain(query);
  if (!q) return [];
  if (kind === "artist") {
    const rank = (k: string) => (k === q ? 0 : k.startsWith(q) ? 1 : k.includes(` ${q}`) ? 2 : 9);
    return artistRows.filter((a) => rank(a.key) < 9).sort((a, b) => rank(a.key) - rank(b.key)).slice(0, 5)
      .map(({ id, name }) => { const cover = knownArtist(id)?.cover; return { id, title: name, ...(cover ? { cover } : {}) }; });
  }
  const words = q.split(" ");
  const rank = (a: (typeof albumRows)[number]) => (a.key === q ? 0 : a.key.startsWith(q) ? 1 : 2);
  return albumRows.filter((a) => words.every((w) => a.all.includes(` ${w}`))).sort((a, b) => rank(a) - rank(b)).slice(0, 5)
    .map(({ id, title, artist }) => ({ id, title, sub: artist, cover: id }));
}
