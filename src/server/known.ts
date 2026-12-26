// What we know about artists and albums without asking anyone.
// Used by the pages, the search and the nightly job.
import "server-only";
import famous from "@/data/famous.json";
import data from "@/data/known.json";
import seeds from "@/data/seeds.json";
import type { Kind } from "@/lib/ids";

type AlbumRow = [title: string, artist: string, artistId: string];
const artists: Record<string, string> = data.artists;
const albums = data.albums as unknown as Record<string, AlbumRow>;

export const knownArtist = (id: string) => (artists[id] ? { title: artists[id], cover: seeds.find((s) => s.id === id)?.cover } : undefined);
export const knownAlbum = (id: string) => albums[id] && { title: albums[id][0], sub: albums[id][1], cover: id };
// Names of artists and albums that have no other data here
const names = new Map<string, { title: string; sub?: string }>([
  ...(famous.artists as [string, string, number][]).map(([id, title]) => [id, { title }] as const),
  ...(famous.albums as [string, string, string, number, number][]).map(([id, title, sub]) => [id, { title, sub }] as const),
]);
/** Whatever we can show at once about an artist or album. */
export const glimpseOf = (kind: Kind, id: string): { title: string; sub?: string; cover?: string | undefined } | undefined =>
  (kind === "artist" ? knownArtist(id) : knownAlbum(id)) ?? (names.has(id) ? { ...names.get(id)!, ...(kind === "album" ? { cover: id } : {}) } : undefined);

export const knownIds = () => ({ artists: Object.keys(artists), albums: Object.keys(albums) });
const singles = new Set(data.singles);
/** For "Surprise me": albums and EPs only. */
export const surprises = Object.keys(albums).filter((id) => !singles.has(id));

/** One record of each artist on the home page. Their order in seeds.json is chosen so that neighbouring stripes go together. */
export const homeRecords = () => seeds.map(({ name, cover, title, year }) => ({ id: cover, title, sub: `${name}, ${year}` }));
