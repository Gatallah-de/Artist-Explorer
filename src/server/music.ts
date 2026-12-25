import "server-only";
import { isMbid, plain, type Kind } from "@/lib/ids";
import { USER_AGENT } from "@/lib/site";
import { cached, MONTH, WEEK } from "./cache";
import { knownMbid } from "./known";
import { listenbrainz, listeners, similarArtists } from "./listenbrainz";
import { musicbrainz } from "./musicbrainz";
import { search } from "./search";

/* ---------- Artist ---------- */

export type Release = { id: string; title: string; year?: number; date?: string; plays?: number };
export type Artist = {
  id: string;
  name: string;
  area?: string;
  begin?: number;
  end?: number;
  group: boolean;
  genres: string[];
  wikidata?: string;
  albums: Release[];
  eps: Release[];
};

const SKIP = new Set(["Compilation", "Live", "Remix", "Demo", "DJ-mix", "Interview", "Audiobook", "Audio drama", "Spokenword", "Field recording"]);

function releases(rows: { id: string; title: string; date?: string; type?: string; second?: string[] }[], type: string): Release[] {
  return rows
    .filter((r) => r.type === type && r.date && !(r.second ?? []).some((s) => SKIP.has(s)))
    .sort((a, b) => a.date!.localeCompare(b.date!))
    .map((r) => ({ id: r.id, title: r.title, date: r.date!, year: Number(r.date!.slice(0, 4)) }));
}

const wikidataId = (url?: string) => url?.match(/Q\d+/)?.[0];
const genreNames = (tags: any[] | undefined, isGenre: (t: any) => boolean, name: (t: any) => string) =>
  (tags ?? []).filter(isGenre).sort((a, b) => b.count - a.count).slice(0, 5).map(name);

/** Drops undefined values, which exactOptionalPropertyTypes and the cache don't like. */
const tidy = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as T;

async function artistFromListenBrainz(id: string): Promise<Artist | null> {
  const [a] = await listenbrainz(`metadata/artist/?artist_mbids=${id}&inc=${encodeURIComponent("artist tag release_group")}`);
  if (!a?.name) return null;
  const rows = (a.release_group ?? []).map((g: any) => ({ id: g.mbid, title: g.name, date: g.date, type: g.type, second: g.secondary_types }));
  const wikidata = wikidataId(a.rels?.wikidata);
  return tidy({
    id, name: a.name, area: a.area, begin: a.begin_year, end: a.end_year, group: a.type !== "Person",
    genres: genreNames(a.tag?.artist, (t) => t.genre_mbid, (t) => t.tag),
    ...(wikidata ? { wikidata } : {}),
    albums: releases(rows, "Album"), eps: releases(rows, "EP"),
  });
}

async function artistFromMusicBrainz(id: string): Promise<Artist | null> {
  const a = await musicbrainz(`artist/${id}?inc=url-rels+genres`);
  if (!a) return null;
  const groups: any[] = [];
  for (let offset = 0; offset < 300; offset += 100) {
    const page = await musicbrainz(`release-group?artist=${a.id}&type=album|ep&release-group-status=website-default&limit=100&offset=${offset}`);
    groups.push(...(page?.["release-groups"] ?? []));
    if (offset + 100 >= (page?.["release-group-count"] ?? 0)) break;
  }
  const rows = groups.map((g) => ({ id: g.id, title: g.title, date: g["first-release-date"], type: g["primary-type"], second: g["secondary-types"] }));
  const wikidata = wikidataId(a.relations?.find((r: any) => r.type === "wikidata")?.url?.resource);
  const year = (d?: string) => (d ? Number(d.slice(0, 4)) : undefined);
  return tidy({
    id: a.id, name: a.name, area: a["begin-area"]?.name ?? a.area?.name, begin: year(a["life-span"]?.begin), end: year(a["life-span"]?.end),
    group: a.type !== "Person", genres: genreNames(a.genres, () => true, (t) => t.name),
    ...(wikidata ? { wikidata } : {}),
    albums: releases(rows, "Album"), eps: releases(rows, "EP"),
  } as Artist);
}

async function withPlays(artist: Artist | null): Promise<Artist | null> {
  const ids = artist && [...artist.albums, ...artist.eps].map((r) => r.id);
  if (!ids?.length) return artist;
  const plays = await listeners("album", ids, "plays").catch(() => null);
  if (!plays) return artist; // the page then sorts by year
  const add = (list: Release[]) => list.map((r) => ({ ...r, plays: plays[r.id] ?? 0 }));
  return { ...artist!, albums: add(artist!.albums), eps: add(artist!.eps) };
}

/** ListenBrainz answers in a fraction of a second; MusicBrainz steps in if it can't. */
export const getArtist = cached("artist-2", MONTH, async (id: string) =>
  withPlays((await artistFromListenBrainz(id).catch(() => null)) ?? (await artistFromMusicBrainz(id))));

/** Members of a band, past and present. Empty for a person. */
export const getMembers = cached("members", MONTH, async (id: string): Promise<string[]> =>
  ((await musicbrainz(`artist/${id}?inc=artist-rels`))?.relations ?? [])
    .filter((r: any) => r.type === "member of band" && r.direction === "backward" && r.artist)
    .map((r: any) => r.artist.id));

/* ---------- Album ---------- */

export type Track = { n: number; title: string; ms?: number };
export type Album = {
  id: string;
  title: string;
  date?: string;
  artists: { id: string; name: string; join: string }[];
  tracks: Track[];
};
export type Person = { id: string; name: string; roles: { role: string; tracks: number[] }[] };
/** `titles` are the tracks of the edition that the track numbers belong to. */
export type Credits = { people: Person[]; titles: string[]; label?: string; release: string; spotify?: string };

async function albumFromListenBrainz(id: string): Promise<Album | null> {
  const g = (await listenbrainz(`metadata/release_group/?release_group_mbids=${id}&inc=${encodeURIComponent("artist tag release recording")}`))[id];
  const title = g?.release_group?.name ?? g?.release?.name;
  const tracks = (g?.recording?.mediums ?? []).flatMap((m: any) => m.tracks ?? []);
  if (!title || !tracks.length) return null;
  return tidy({
    id, title, date: g.release_group?.date ?? g.release?.date,
    artists: (g.artist?.artists ?? []).map((a: any) => ({ id: a.artist_mbid, name: a.name, join: a.join_phrase ?? "" })),
    tracks: tracks.map((t: any, i: number) => tidy({ n: i + 1, title: t.name, ms: t.length })),
  });
}

const flatTracks = (r: any): any[] => (r?.media ?? []).flatMap((m: any) => m.tracks ?? []);

const editions = cached("editions-2", MONTH, async (id: string): Promise<{ album: Album; credits: Credits } | null> => {
  const page = await musicbrainz(
    `release?release-group=${id}&status=official&limit=12&inc=media+recordings+labels+artist-credits+release-groups+artist-rels+recording-level-rels+work-rels+work-level-rels+url-rels`,
  );
  const all: any[] = page?.releases ?? [];
  if (!all.length) return null;
  // Best is the edition whose track list the page shows. Otherwise the usual one:
  // the most common track count, then the earliest date.
  const shown = (await albumFromListenBrainz(id).catch(() => null))?.tracks.map((t) => plain(t.title)).join("|");
  const same = (r: any) => (shown && flatTracks(r).map((t) => plain(t.title)).join("|") === shown ? 1 : 0);
  const counts = new Map<number, number>();
  for (const r of all) counts.set(flatTracks(r).length, (counts.get(flatTracks(r).length) ?? 0) + 1);
  const main = [...all].sort((a, b) =>
    same(b) - same(a) || counts.get(flatTracks(b).length)! - counts.get(flatTracks(a).length)! || (a.date || "9").localeCompare(b.date || "9"))[0];
  return { album: toAlbum(id, main), credits: toCredits(main, all) };
});

function toAlbum(id: string, r: any): Album {
  return tidy({
    id, title: r["release-group"]?.title ?? r.title, date: r["release-group"]?.["first-release-date"] || r.date,
    artists: (r["artist-credit"] ?? []).map((c: any) => ({ id: c.artist.id, name: c.name, join: c.joinphrase ?? "" })),
    tracks: flatTracks(r).map((t, i) => tidy({ n: i + 1, title: t.title, ms: t.length })),
  } as Album);
}

const PLAIN_ROLE: Record<string, string> = {
  membranophone: "drums", "drums (drum set)": "drums", "bass guitar": "bass", "electric bass guitar": "bass",
  "treble recorder / alto recorder": "alto recorder", "lead vocals": "vocals", "other vocals": "vocals", vocal: "vocals",
  instrument: "instruments", mix: "mixing", recording: "recording", engineer: "engineer", producer: "producer", "design/illustration": "design",
};
// Legal entries and dedications
const NOT_A_CREDIT = new Set([
  "phonographic copyright", "copyright", "licensor", "licensee", "publishing", "published", "legal representation", "booking",
  "distributed", "manufactured", "pressed", "tribute", "dedicated to", "dedication", "named after", "commissioned", "previous attribution", "rights society",
]);
const QUALIFIERS = new Set(["guest", "additional", "solo", "minor", "co", "executive", "associate", "assistant"]);

function roleNames(rel: any): string[] {
  const attributes: string[] = rel.attributes ?? [];
  if (rel.type === "instrument" || rel.type === "vocal") {
    const named = attributes.filter((a) => !QUALIFIERS.has(a));
    return (named.length ? named : [rel.type]).map((r) => PLAIN_ROLE[r] ?? r);
  }
  const prefix = attributes.filter((a) => a === "executive" || a === "assistant" || a === "co").join(" ");
  return [`${prefix} ${PLAIN_ROLE[rel.type] ?? rel.type}`.trim()];
}

/** Everyone credited on any edition. Track numbers come from the usual edition only. */
export function toCredits(main: any, all: any[]): Credits {
  const people = new Map<string, { name: string; roles: Map<string, Set<number>> }>();
  const add = (rel: any, n?: number) => {
    if (!rel.artist || NOT_A_CREDIT.has(rel.type)) return;
    const p = people.get(rel.artist.id) ?? { name: rel.artist.name, roles: new Map() };
    people.set(rel.artist.id, p);
    for (const role of roleNames(rel)) {
      const tracks = p.roles.get(role) ?? new Set<number>();
      p.roles.set(role, tracks);
      if (n) tracks.add(n);
    }
  };
  for (const r of [main, ...all.filter((x) => x !== main)]) {
    for (const rel of r.relations ?? []) add(rel);
    flatTracks(r).forEach((t, i) => {
      const rels = [...(t.recording?.relations ?? [])];
      for (const w of t.recording?.relations ?? []) rels.push(...(w.work?.relations ?? []));
      for (const rel of rels) add(rel, r === main ? i + 1 : undefined);
    });
  }
  const spotify = [main, ...all].flatMap((r) => r.relations ?? []).map((r: any) => r.url?.resource?.match(/open\.spotify\.com\/album\/(\w{22})/)?.[1]).find(Boolean);
  const label = main["label-info"]?.[0]?.label?.name;
  return {
    people: [...people].map(([id, p]) => ({ id, name: p.name, roles: [...p.roles].map(([role, t]) => ({ role, tracks: [...t].sort((a, b) => a - b) })) })),
    titles: flatTracks(main).map((t) => t.title), release: main.id, ...(label ? { label } : {}), ...(spotify ? { spotify } : {}),
  };
}

const quickAlbum = cached("album", MONTH, albumFromListenBrainz);

// Cached functions must not call each other: inside one, Next skips the cache and old data is lost.
export const getAlbum = async (id: string): Promise<Album | null> =>
  (await quickAlbum(id).catch(() => null)) ?? (await editions(id))?.album ?? null;

export const getCredits = async (id: string) => (await editions(id))?.credits ?? null;

/* ---------- Extras for the artist page ---------- */

export type TopTrack = { id: string; title: string; album?: string; ms?: number };

export const getTopTracks = cached("top-tracks", WEEK, async (id: string): Promise<TopTrack[]> => {
  const rows: any[] = await listenbrainz(`popularity/top-recordings-for-artist/${id}`);
  const seen = new Set<string>();
  return rows
    .filter((r) => r.recording_name && !seen.has(plain(r.recording_name)) && seen.add(plain(r.recording_name)))
    .slice(0, 10)
    .map((r) => tidy({ id: r.recording_mbid, title: r.recording_name, album: r.release_name, ms: r.length }));
});

export const getSimilar = cached("similar", MONTH, async (id: string): Promise<{ id: string; name: string }[]> =>
  ((await similarArtists(id)) as any[]).filter((a) => a.artist_mbid !== id).slice(0, 8).map((a) => ({ id: a.artist_mbid, name: a.name })));

export type Bio = { text: string; url: string };

/** The Wikipedia page comes from the artist's Wikidata entry, never from the name. */
export const getBio = cached("bio", MONTH, async (wikidata: string): Promise<Bio | null> => {
  const get = async (url: string) => {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, cache: "no-store", signal: AbortSignal.timeout(6000) });
      if (res.status === 404) return null;
      if (res.ok) return res.json();
      const wait = Number(res.headers.get("retry-after")) || 1;
      if (attempt === 2 || wait > 5 || (res.status !== 429 && res.status < 500)) throw new Error(`${new URL(url).host}: HTTP ${res.status}, retry after ${wait} s`);
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
  };
  const data = await get(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${wikidata}&props=sitelinks&sitefilter=enwiki&format=json`);
  const title = data?.entities?.[wikidata]?.sitelinks?.enwiki?.title;
  if (!title) return null;
  const page = await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  return page?.extract && page.type === "standard" ? { text: page.extract, url: page.content_urls.desktop.page } : null;
});

/* ---------- Old Spotify links ---------- */

const lookUp = cached("spotify-id", WEEK, async (kind: string, spotifyId: string): Promise<string | null> => {
  const isArtist = kind === "artist";
  const page = await musicbrainz(`url?resource=https://open.spotify.com/${kind}/${spotifyId}&inc=${isArtist ? "artist" : "release"}-rels`);
  const id = (page?.relations ?? []).map((r: any) => (isArtist ? r.artist : r.release)?.id).find(Boolean);
  if (!id || isArtist) return id ?? null;
  return (await musicbrainz(`release/${id}?inc=release-groups`))?.["release-group"]?.id ?? null;
});

/** The MusicBrainz ID for a Spotify ID, or null if MusicBrainz doesn't have the link. */
export async function fromSpotifyId(kind: Kind, spotifyId: string, title = ""): Promise<string | null> {
  const id = knownMbid(kind, spotifyId) ?? (await lookUp(kind, spotifyId));
  if (id || kind !== "artist" || !title) return id;
  // Artist favourites carry a name. Use it only if exactly one artist has that name.
  const same = (await search("artist", title)).hits.filter((h) => plain(h.title) === plain(title));
  return same.length === 1 && isMbid(same[0]!.id) ? same[0]!.id : null;
}
