import "server-only";
import data from "@/data/people.json";
import { rank } from "@/lib/credits";
import { plain } from "@/lib/ids";
import { roleNames, shortRoles } from "@/lib/roles";
import { cached, inTime, MONTH } from "./cache";
import { listenbrainz, listeners, recordingAlbums } from "./listenbrainz";
import { musicbrainz } from "./musicbrainz";
import { isMainAlbum } from "./music";

/** An album someone is credited on, and what they did there. */
export type Work = { id: string; title: string; by: string; year?: number; plays?: number; roles: string[] };
export type Person = { name: string; /** Has records of their own, so there is an artist page. */ artist: boolean; works: Work[] };

/* ---------- Built-in index: people on at least two well-known albums ---------- */

const people = data.people as unknown as Record<string, [name: string, on: string]>;
const albums = data.albums as unknown as [id: string, title: string, by: string, year: number][];

export const ordered = (roles: Iterable<string>) => shortRoles(roles).sort((a, b) => rank(a) - rank(b));

/** What the index knows, most listened first. "3:0.5,17:2" is album 3 with roles 0 and 5, and album 17 with role 2. */
export function knownPerson(id: string): Person | undefined {
  const row = people[id];
  if (!row) return undefined;
  const works = row[1].split(",").map((part): Work => {
    const [at, roles] = part.split(":") as [string, string];
    const [album, title, by, year] = albums[Number(at)]!;
    return { id: album, title, by, ...(year ? { year } : {}), roles: ordered(roles.split(".").map((r) => data.roles[Number(r)]!)) };
  });
  return { name: row[0], artist: false, works };
}

/* ---------- Everything else ---------- */

const chunks = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Albums and EPs of these artists, without live records, compilations and the like. */
async function ownAlbums(artists: string[]): Promise<{ all: Set<string>; main: Map<string, { artist: string; title: string; by: string; date?: string }> }> {
  const all = new Set<string>();
  const main = new Map<string, { artist: string; title: string; by: string; date?: string }>();
  const rows = (await Promise.all(chunks(artists, 12).map((ids) => listenbrainz(`metadata/artist/?artist_mbids=${ids.join(",")}&inc=${encodeURIComponent("artist release_group")}`)))).flat();
  for (const a of rows) {
    for (const g of a?.release_group ?? []) {
      all.add(g.mbid);
      if (isMainAlbum(g.type, g.secondary_types)) main.set(g.mbid, { artist: a.artist_mbid, title: g.name, by: g.artist_credit_name ?? a.name, ...(g.date ? { date: g.date } : {}) });
    }
  }
  return { all, main };
}

const VARIOUS = "89ad4ac3-39f7-470e-963a-56509c546377";
const MOST = 225;
type Roles = Record<string, string[]>;

const collect = () => {
  const found = new Map<string, Set<string>>();
  return {
    add(key: string | undefined, roles: Iterable<string>) {
      if (!key) return;
      const set = found.get(key) ?? new Set<string>();
      found.set(key, set);
      for (const r of roles) set.add(r);
    },
    done: (): Roles => Object.fromEntries([...found].map(([k, v]) => [k, [...v]])),
  };
};

/**
 * "Hunky Dory (30th anniversary edition)" and "Hunky Dory" by the same artist are the same album.
 * Empty if the title can't tell: Weezer have several albums called Weezer.
 */
function albumKey(title: string, by: string): string {
  const name = plain(title.replace(/\s*[([][^)\]]*(edition|remaster|deluxe|anniversary|expanded|reissue|bonus|mono|stereo)[^)\]]*[)\]]/gi, ""));
  const artist = plain(by);
  return name && artist && name !== artist ? `${name}|${artist}` : "";
}
const credit = (x: any): string => (x["artist-credit"] ?? []).map((c: any) => c.name + (c.joinphrase ?? "")).join("");

/**
 * Everything a person is credited on. MusicBrainz lists songs and releases in one answer, and
 * ListenBrainz guesses which album each song is from: `songs` are {album: {song: roles}},
 * to be checked with the track list. `releases` still need their
 * album: one per title and artist, and none for editions of an album that is already in the list.
 */
export const getCreditsOf = cached("credits-of", MONTH, async (id: string) => {
  const a = await musicbrainz(`artist/${id}?inc=recording-rels+release-rels+release-group-rels+artist-credits`);
  if (!a) return null;
  const [albums, songs, releases] = [collect(), collect(), collect()];
  const keys = new Map<string, string>(); // release: title and artist
  const singer = new Map<string, string>(); // song: artist
  for (const rel of a.relations ?? []) {
    const roles = roleNames(rel);
    if (!roles.length) continue;
    if (rel.recording) {
      songs.add(rel.recording.id, roles);
      singer.set(rel.recording.id, credit(rel.recording));
    } else if (rel.release) {
      releases.add(rel.release.id, roles);
      keys.set(rel.release.id, albumKey(rel.release.title ?? "", credit(rel.release)));
    } else if (rel.release_group) albums.add(rel.release_group.id, roles);
  }
  const bySong = songs.done();
  const [maps, own] = await Promise.all([Promise.all(chunks(Object.keys(bySong).slice(0, 4000), 400).map(recordingAlbums)), ownAlbums([id])]);
  const guessed: Record<string, Roles> = {};
  const byKey = new Map<string, string>();
  for (const map of maps) for (const [song, [album, title]] of Object.entries(map)) {
    (guessed[album] ??= {})[song] = bySong[song] ?? [];
    byKey.set(albumKey(title, singer.get(song) ?? ""), album);
  }
  for (const [album, { title, by }] of own.main) {
    albums.add(album, []);
    byKey.set(albumKey(title, by), album);
  }
  for (const w of knownPerson(id)?.works ?? []) byKey.set(albumKey(w.title, w.by), w.id);
  const open = collect();
  const firstOf = new Map<string, string>();
  for (const [release, roles] of Object.entries(releases.done())) {
    const key = keys.get(release) ?? "";
    const album = key && byKey.get(key);
    if (album) albums.add(album, roles);
    else {
      if (!firstOf.has(key)) firstOf.set(key, release);
      open.add(key ? firstOf.get(key) : release, roles);
    }
  }
  return { name: a.name as string, albums: albums.done(), songs: guessed, releases: open.done(), own: [...own.main.keys()], notMain: [...own.all].filter((x) => !own.main.has(x)) };
});

/** The album of each release. 100 per request. */
const albumsOf = cached("albums-of", MONTH, async (releases: string): Promise<Record<string, string>> => {
  const found = await musicbrainz(`release?limit=100&query=${encodeURIComponent(`reid:(${releases.split(",").join(" OR ")})`)}`);
  return Object.fromEntries((found?.releases ?? []).flatMap((r: any) => (r["release-group"]?.id ? [[r.id, r["release-group"].id]] : [])));
});

/** Titles, years and plays of the most played albums. `input` is JSON: { albums, songs, own, notMain }. */
const describe = cached("person-albums", MONTH, async (id: string, input: string): Promise<Work[]> => {
  const { albums: sure, songs, own, notMain } = JSON.parse(input) as { albums: Roles; songs: Record<string, Roles>; own: string[]; notMain: string[] };
  const all = [...new Set([...Object.keys(sure), ...Object.keys(songs)])];
  const plays = await listeners("album", all.slice(0, 1000), "plays");
  const most = all.sort((x, y) => (plays[y] ?? 0) - (plays[x] ?? 0)).slice(0, MOST);
  const about: Record<string, any> = Object.assign({}, ...(await Promise.all(
    chunks(most, 75).map((ids) => listenbrainz(`metadata/release_group/?inc=${encodeURIComponent("artist recording")}&release_group_mbids=${ids.join(",")}`)))));
  const inIndex = new Set(knownPerson(id)?.works.map((w) => w.id));
  // Only an artist's own list says which records are live or compilations. Known albums need no check.
  const open = most.filter((album) => !inIndex.has(album) && !own.includes(album) && !notMain.includes(album));
  const artists = [...new Set(open.map((album) => about[album]?.artist?.artists?.[0]?.artist_mbid as string | undefined))].filter((x): x is string => Boolean(x) && x !== VARIOUS && x !== id);
  const theirs = await ownAlbums(artists);
  const main = new Set([...own, ...(theirs.main.keys())]);
  const other = new Set([...notMain, ...(theirs.all)]);
  return most.flatMap((album): Work[] => {
    const g = about[album]?.release_group;
    const by = about[album]?.artist;
    if (!g?.name || !isMainAlbum(g.type, [])) return [];
    if (!inIndex.has(album) && (by?.artists?.some((x: any) => x.artist_mbid === VARIOUS) || (other.has(album) && !main.has(album)))) return [];
    // A live version of a song doesn't put anyone on the studio album: it must be this very recording
    const tracks: string[] = (about[album].recording?.mediums ?? []).flatMap((m: any) => (m.tracks ?? []).map((t: any) => t.recording_mbid));
    const played = tracks.filter((t) => songs[album]?.[t]);
    if (!sure[album] && !played.length) return [];
    const year = Number(g.date?.slice(0, 4));
    const roles = ordered([...(sure[album] ?? []), ...played.flatMap((t) => songs[album]![t]!)]);
    return [{ id: album, title: g.name, by: by?.name ?? "", ...(year ? { year } : {}), plays: plays[album] ?? 0, roles: roles.length ? roles : ["main artist"] }];
  });
});

export type Full = Person & { partial: boolean; /** There may be more than we list */ more: boolean };

/** All albums of a person. `partial` if some were still missing shortly before `until`; they are there next time. */
export async function getPerson(id: string, until: number): Promise<Full | null> {
  const found = await getCreditsOf(id);
  if (!found) return null;
  const albums = collect();
  for (const [album, roles] of Object.entries(found.albums)) albums.add(album, roles);
  for (const w of knownPerson(id)?.works ?? []) albums.add(w.id, w.roles);
  // Two requests at most: beyond 200 releases it's nearly always the same albums again
  const releases = chunks(Object.keys(found.releases).sort().slice(0, 200), 100);
  // Describing the albums takes about two seconds
  const maps = await Promise.all(releases.map((ids) => inTime(albumsOf(ids.join(",")), until - 2500).catch(() => undefined)));
  for (const map of maps) for (const [release, album] of Object.entries(map ?? {})) albums.add(album, found.releases[release] ?? []);
  const works = await describe(id, JSON.stringify({ albums: albums.done(), songs: found.songs, own: found.own, notMain: found.notMain }));
  return { name: found.name, artist: found.own.length > 0, works, partial: maps.includes(undefined), more: new Set([...Object.keys(albums.done()), ...Object.keys(found.songs)]).size > MOST };
}

/* ---------- Links in the credits ---------- */

/** Who of these people has records of their own, other than this album. One request for all of them. */
const withOwnAlbums = cached("own-albums", MONTH, async (album: string, ids: string): Promise<string[]> => {
  const { main } = await ownAlbums(ids.split(","));
  return [...new Set([...main].filter(([id]) => id !== album).map(([, g]) => g.artist))];
});

const onAnother = (person: string, album: string) => knownPerson(person)?.works.some((w) => w.id !== album) ?? false;

/** People with at least one other album. Only they get a link. */
export async function linkable(album: string, ids: string[]): Promise<Set<string>> {
  const known = ids.filter((id) => onAnother(id, album));
  const rest = ids.filter((id) => !known.includes(id)).sort();
  return new Set([...known, ...(rest.length ? await withOwnAlbums(album, rest.join(",")) : [])]);
}

/** The ones we can name without asking anyone. */
export const linkableNow = (album: string, ids: string[]) => new Set(ids.filter((id) => onAnother(id, album)));
