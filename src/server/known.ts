import "server-only";
import famous from "@/data/famous.json";
import data from "@/data/known.json";
import seeds from "@/data/seeds.json";
import type { Kind } from "@/lib/ids";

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

export type Hit = { id: string; title: string; sub?: string; cover?: string };

/** One record of each artist on the home page. Their order in seeds.json is chosen so that neighbouring stripes go together. */
export const homeRecords = () => seeds.map(({ name, cover, title, year }) => ({ id: cover, title, sub: `${name}, ${year}` }));
