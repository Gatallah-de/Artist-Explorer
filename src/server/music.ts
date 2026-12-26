// Everything about an artist or an album: records, songs, credits, a short text.
// Used by the pages of artists and albums, /api/ready and the nightly job.
import "server-only";
import { plain } from "@/lib/ids";
import { roleNames } from "@/lib/roles";
import { USER_AGENT } from "@/lib/site";
import { cached, MONTH, WEEK } from "./cache";
import { listenbrainz, listeners, similarArtists } from "./listenbrainz";
import { musicbrainz } from "./musicbrainz";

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

const SKIP = new Set([
  "Compilation",
  "Live",
  "Remix",
  "Demo",
  "DJ-mix",
  "Interview",
  "Audiobook",
  "Audio drama",
  "Spokenword",
  "Field recording",
]);

/** Albums and EPs, but no live records, compilations and so on. */
export const isMainAlbum = (type?: string, second?: string[]) =>
  (type === "Album" || type === "EP") && !(second ?? []).some((s) => SKIP.has(s));

function releases(
  rows: { id: string; title: string; date?: string; type?: string; second?: string[] }[],
  type: string,
): Release[] {
  return rows
    .filter((r) => r.type === type && r.date && !(r.second ?? []).some((s) => SKIP.has(s)))
    .sort((a, b) => a.date!.localeCompare(b.date!))
    .map((r) => ({ id: r.id, title: r.title, date: r.date!, year: Number(r.date!.slice(0, 4)) }));
}

const wikidataId = (url?: string) => url?.match(/Q\d+/)?.[0];
const genreNames = (tags: any[] | undefined, isGenre: (t: any) => boolean, name: (t: any) => string) =>
  (tags ?? [])
    .filter(isGenre)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map(name);

/** Drops undefined values, which exactOptionalPropertyTypes and the cache don't like. */
const tidy = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as T;

async function artistFromListenBrainz(id: string): Promise<Artist | null> {
  const [a] = await listenbrainz(
    `metadata/artist/?artist_mbids=${id}&inc=${encodeURIComponent("artist tag release_group")}`,
  );
  if (!a?.name) return null;
  const rows = (a.release_group ?? []).map((g: any) => ({
    id: g.mbid,
    title: g.name,
    date: g.date,
    type: g.type,
    second: g.secondary_types,
  }));
  const wikidata = wikidataId(a.rels?.wikidata);
  return tidy({
    id,
    name: a.name,
    area: a.area,
    begin: a.begin_year,
    end: a.end_year,
    group: a.type !== "Person",
    genres: genreNames(
      a.tag?.artist,
      (t) => t.genre_mbid,
      (t) => t.tag,
    ),
    ...(wikidata ? { wikidata } : {}),
    albums: releases(rows, "Album"),
    eps: releases(rows, "EP"),
  });
}

async function artistFromMusicBrainz(id: string): Promise<Artist | null> {
  const a = await musicbrainz(`artist/${id}?inc=url-rels+genres`);
  if (!a) return null;
  const groups: any[] = [];
  for (let offset = 0; offset < 300; offset += 100) {
    const page = await musicbrainz(
      `release-group?artist=${a.id}&type=album|ep&release-group-status=website-default&limit=100&offset=${offset}`,
    );
    groups.push(...(page?.["release-groups"] ?? []));
    if (offset + 100 >= (page?.["release-group-count"] ?? 0)) break;
  }
  const rows = groups.map((g) => ({
    id: g.id,
    title: g.title,
    date: g["first-release-date"],
    type: g["primary-type"],
    second: g["secondary-types"],
  }));
  const wikidata = wikidataId(a.relations?.find((r: any) => r.type === "wikidata")?.url?.resource);
  const year = (d?: string) => (d ? Number(d.slice(0, 4)) : undefined);
  return tidy({
    id: a.id,
    name: a.name,
    area: a["begin-area"]?.name ?? a.area?.name,
    begin: year(a["life-span"]?.begin),
    end: year(a["life-span"]?.end),
    group: a.type !== "Person",
    genres: genreNames(a.genres, () => true, (t) => t.name),
    ...(wikidata ? { wikidata } : {}),
    albums: releases(rows, "Album"),
    eps: releases(rows, "EP"),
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
  withPlays((await artistFromListenBrainz(id).catch(() => null)) ?? (await artistFromMusicBrainz(id))),
);

/** Members of a band, past and present. Empty for a person. */
export const getMembers = cached("members", MONTH, async (id: string): Promise<string[]> =>
  ((await musicbrainz(`artist/${id}?inc=artist-rels`))?.relations ?? [])
    .filter((r: any) => r.type === "member of band" && r.direction === "backward" && r.artist)
    .map((r: any) => r.artist.id),
);

/* ---------- Album ---------- */

type Track = { n: number; title: string; ms?: number };
export type Album = {
  id: string;
  title: string;
  date?: string;
  artists: { id: string; name: string; join: string }[];
  tracks: Track[];
};
type Person = { id: string; name: string; roles: { role: string; tracks: number[] }[] };
/** `titles` are the tracks of the edition that the track numbers belong to. */
export type Credits = { people: Person[]; titles: string[]; label?: string };

async function albumFromListenBrainz(id: string): Promise<Album | null> {
  const include = encodeURIComponent("artist tag release recording");
  const found = await listenbrainz(`metadata/release_group/?release_group_mbids=${id}&inc=${include}`);
  const g = found[id];
  const title = g?.release_group?.name ?? g?.release?.name;
  const tracks = (g?.recording?.mediums ?? []).flatMap((m: any) => m.tracks ?? []);
  if (!title || !tracks.length) return null;
  return tidy({
    id,
    title,
    date: g.release_group?.date ?? g.release?.date,
    artists: (g.artist?.artists ?? []).map((a: any) => ({
      id: a.artist_mbid,
      name: a.name,
      join: a.join_phrase ?? "",
    })),
    tracks: tracks.map((t: any, i: number) => tidy({ n: i + 1, title: t.name, ms: t.length })),
  });
}

/** "Artist & Artist" as printed on the album. */
export const byline = (album: Album) => album.artists.map((a) => a.name + a.join).join("");

const flatTracks = (r: any): any[] => (r?.media ?? []).flatMap((m: any) => m.tracks ?? []);

const editions = cached("editions-2", MONTH, async (id: string): Promise<{ album: Album; credits: Credits } | null> => {
  const page = await musicbrainz(
    `release?release-group=${id}&status=official&limit=12&inc=media+recordings+labels+artist-credits+release-groups+artist-rels+recording-level-rels+work-rels+work-level-rels`,
  );
  const all: any[] = page?.releases ?? [];
  if (!all.length) return null;
  // Best is the edition whose track list the page shows. Otherwise the usual one:
  // the most common track count, then the earliest date.
  const titles = (tracks: { title: string }[]) => tracks.map((track) => plain(track.title)).join("|");
  const onPage = await albumFromListenBrainz(id).catch(() => null);
  const shown = onPage && titles(onPage.tracks);
  const isShown = (release: any) => (shown && titles(flatTracks(release)) === shown ? 1 : 0);

  const editionsWith = new Map<number, number>(); // track count: how many editions have it
  for (const release of all) {
    const count = flatTracks(release).length;
    editionsWith.set(count, (editionsWith.get(count) ?? 0) + 1);
  }
  const common = (release: any) => editionsWith.get(flatTracks(release).length)!;
  const date = (release: any): string => release.date || "9"; // without a date it comes last

  const [main] = [...all].sort(
    (a, b) => isShown(b) - isShown(a) || common(b) - common(a) || date(a).localeCompare(date(b)),
  );
  return { album: toAlbum(id, main), credits: toCredits(main, all) };
});

function toAlbum(id: string, r: any): Album {
  return tidy({
    id,
    title: r["release-group"]?.title ?? r.title,
    date: r["release-group"]?.["first-release-date"] || r.date,
    artists: (r["artist-credit"] ?? []).map((c: any) => ({ id: c.artist.id, name: c.name, join: c.joinphrase ?? "" })),
    tracks: flatTracks(r).map((t, i) => tidy({ n: i + 1, title: t.title, ms: t.length })),
  } as Album);
}

/** Everyone credited on any edition. Track numbers come from the usual edition only. */
function toCredits(main: any, all: any[]): Credits {
  const people = new Map<string, { name: string; tracksOfRole: Map<string, Set<number>> }>();
  const add = (rel: any, trackNumber?: number) => {
    const roles = rel.artist ? roleNames(rel) : [];
    if (!roles.length) return;
    const person = people.get(rel.artist.id) ?? { name: rel.artist.name, tracksOfRole: new Map() };
    people.set(rel.artist.id, person);
    for (const role of roles) {
      const tracks = person.tracksOfRole.get(role) ?? new Set<number>();
      person.tracksOfRole.set(role, tracks);
      if (trackNumber) tracks.add(trackNumber);
    }
  };

  const mainFirst = [main, ...all.filter((release) => release !== main)];
  for (const release of mainFirst) {
    for (const rel of release.relations ?? []) add(rel);
    flatTracks(release).forEach((track, i) => {
      // Who played is noted at the recording, who wrote it at the song behind it
      const played: any[] = track.recording?.relations ?? [];
      const wrote = played.flatMap((rel) => rel.work?.relations ?? []);
      for (const rel of [...played, ...wrote]) add(rel, release === main ? i + 1 : undefined);
    });
  }

  const label = main["label-info"]?.[0]?.label?.name;
  const inOrder = (tracks: Set<number>) => [...tracks].sort((a, b) => a - b);
  return {
    people: [...people].map(([id, { name, tracksOfRole }]) => ({
      id,
      name,
      roles: [...tracksOfRole].map(([role, tracks]) => ({ role, tracks: inOrder(tracks) })),
    })),
    titles: flatTracks(main).map((track) => track.title),
    ...(label ? { label } : {}),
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
  ((await similarArtists(id)) as any[])
    .filter((a) => a.artist_mbid !== id)
    .slice(0, 8)
    .map((a) => ({ id: a.artist_mbid, name: a.name })),
);

export type Bio = { text: string; url: string };

/** The Wikipedia page comes from the artist's Wikidata entry, never from the name. */
export const getBio = cached("bio", MONTH, async (wikidata: string): Promise<Bio | null> => {
  const get = async (url: string) => {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT },
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      });
      if (res.status === 404) return null;
      if (res.ok) return res.json();
      const wait = Number(res.headers.get("retry-after")) || 1;
      if (attempt === 2 || wait > 5 || (res.status !== 429 && res.status < 500))
        throw new Error(`${new URL(url).host}: HTTP ${res.status}, retry after ${wait} s`);
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
  };
  const data = await get(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${wikidata}&props=sitelinks&sitefilter=enwiki&format=json`,
  );
  const title = data?.entities?.[wikidata]?.sitelinks?.enwiki?.title;
  if (!title) return null;
  const page = await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  return page?.extract && page.type === "standard" ? { text: page.extract, url: page.content_urls.desktop.page } : null;
});
