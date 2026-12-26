// Everyone in the credits: which albums they are on and what they did there.
// Used by the pages of people and albums, and by connections.ts.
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
type Work = { id: string; title: string; by: string; year?: number; plays?: number; roles: string[] };
export type Person = {
  name: string;
  /** Has records of their own, so there is an artist page. */ artist: boolean;
  works: Work[];
};

/* ---------- Built-in index: people on at least two well-known albums ---------- */

const people = data.people as unknown as Record<string, [name: string, on: string]>;
const albums = data.albums as unknown as [id: string, title: string, by: string, year: number][];

export const ordered = (roles: Iterable<string>) => shortRoles(roles).sort((a, b) => rank(a) - rank(b));

/** What the index knows, most listened first. "3:0.5,17:2" is album 3 with roles 0 and 5, and album 17 with role 2. */
export function knownPerson(id: string): Person | undefined {
  const row = people[id];
  if (!row) return undefined;
  const [name, credits] = row;
  const works = credits.split(",").map((credit): Work => {
    const [albumNumber, roleNumbers] = credit.split(":") as [string, string];
    const [album, title, by, year] = albums[Number(albumNumber)]!;
    const roles = roleNumbers.split(".").map((number) => data.roles[Number(number)]!);
    return { id: album, title, by, ...(year ? { year } : {}), roles: ordered(roles) };
  });
  return { name, artist: false, works };
}

/* ---------- Everything else ---------- */

const chunks = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

type OwnAlbum = { artist: string; title: string; by: string };

/** The records of these artists: `all` of them, and `main` without live records, compilations and the like. */
async function ownAlbums(artists: string[]): Promise<{ all: Set<string>; main: Map<string, OwnAlbum> }> {
  const all = new Set<string>();
  const main = new Map<string, OwnAlbum>();
  const include = encodeURIComponent("artist release_group");
  const answers = await Promise.all(
    chunks(artists, 12).map((ids) => listenbrainz(`metadata/artist/?artist_mbids=${ids.join(",")}&inc=${include}`)),
  );
  for (const artist of answers.flat()) {
    for (const album of artist?.release_group ?? []) {
      all.add(album.mbid);
      if (!isMainAlbum(album.type, album.secondary_types)) continue;
      const by = album.artist_credit_name ?? artist.name;
      main.set(album.mbid, { artist: artist.artist_mbid, title: album.name, by });
    }
  }
  return { all, main };
}

const VARIOUS_ARTISTS = "89ad4ac3-39f7-470e-963a-56509c546377";
const MOST = 225; // albums on a person's page
type Roles = Record<string, string[]>;

/** Collects roles under a key, such as an album, each role once. */
const collect = () => {
  const found = new Map<string, Set<string>>();
  return {
    add(key: string | undefined, roles: Iterable<string>) {
      if (!key) return;
      const set = found.get(key) ?? new Set<string>();
      found.set(key, set);
      for (const role of roles) set.add(role);
    },
    done: (): Roles => Object.fromEntries([...found].map(([key, roles]) => [key, [...roles]])),
  };
};

// "(30th anniversary edition)" or "[Deluxe]" at the end of a title
const EDITION = /\s*[([][^)\]]*(edition|remaster|deluxe|anniversary|expanded|reissue|bonus|mono|stereo)[^)\]]*[)\]]/gi;

/**
 * "Hunky Dory (30th anniversary edition)" and "Hunky Dory" by the same artist are the same album.
 * Empty if the title can't tell: Weezer have several albums called Weezer.
 */
function albumKey(title: string, by: string): string {
  const name = plain(title.replace(EDITION, ""));
  const artist = plain(by);
  return name && artist && name !== artist ? `${name}|${artist}` : "";
}

/** "Artist & Artist" of a song or a release. */
const creditedTo = (item: any): string =>
  (item["artist-credit"] ?? []).map((artist: any) => artist.name + (artist.joinphrase ?? "")).join("");

/**
 * Everything a person is credited on. MusicBrainz lists songs and releases in one answer, and
 * ListenBrainz guesses which album each song is from: `songs` are {album: {song: roles}},
 * to be checked with the track list. `releases` still need their
 * album: one per title and artist, and none for editions of an album that is already in the list.
 */
export const getCreditsOf = cached("credits-of", MONTH, async (id: string) => {
  const person = await musicbrainz(`artist/${id}?inc=recording-rels+release-rels+release-group-rels+artist-credits`);
  if (!person) return null;

  // 1. Sort the credits: some are for an album, some for a song, some for one release of an album
  const albums = collect();
  const songs = collect();
  const releases = collect();
  const keyOfRelease = new Map<string, string>(); // title and artist
  const artistOfSong = new Map<string, string>();
  for (const rel of person.relations ?? []) {
    const roles = roleNames(rel);
    if (!roles.length) continue;
    if (rel.recording) {
      songs.add(rel.recording.id, roles);
      artistOfSong.set(rel.recording.id, creditedTo(rel.recording));
    } else if (rel.release) {
      releases.add(rel.release.id, roles);
      keyOfRelease.set(rel.release.id, albumKey(rel.release.title ?? "", creditedTo(rel.release)));
    } else if (rel.release_group) {
      albums.add(rel.release_group.id, roles);
    }
  }

  // 2. Find the album of each song, and note which albums we know by title and artist
  const rolesOfSong = songs.done();
  const [answers, own] = await Promise.all([
    Promise.all(chunks(Object.keys(rolesOfSong).slice(0, 4000), 400).map(recordingAlbums)),
    ownAlbums([id]),
  ]);
  const guessed: Record<string, Roles> = {};
  const byKey = new Map<string, string>();
  for (const albumOfSong of answers) {
    for (const [song, [album, title]] of Object.entries(albumOfSong)) {
      guessed[album] ??= {};
      guessed[album][song] = rolesOfSong[song] ?? [];
      byKey.set(albumKey(title, artistOfSong.get(song) ?? ""), album);
    }
  }
  for (const [album, { title, by }] of own.main) {
    albums.add(album, []);
    byKey.set(albumKey(title, by), album);
  }
  for (const work of knownPerson(id)?.works ?? []) byKey.set(albumKey(work.title, work.by), work.id);

  // 3. A release belongs to an album from step 2, or stays open. Of several editions only the first stays
  const open = collect();
  const firstWithKey = new Map<string, string>();
  for (const [release, roles] of Object.entries(releases.done())) {
    const key = keyOfRelease.get(release) ?? "";
    const album = key && byKey.get(key);
    if (album) {
      albums.add(album, roles);
      continue;
    }
    if (!firstWithKey.has(key)) firstWithKey.set(key, release);
    open.add(key ? firstWithKey.get(key) : release, roles);
  }
  return {
    name: person.name as string,
    albums: albums.done(),
    songs: guessed,
    releases: open.done(),
    own: [...own.main.keys()],
    notMain: [...own.all].filter((album) => !own.main.has(album)),
  };
});

/** The album of each release. 100 per request. */
const albumsOf = cached("albums-of", MONTH, async (releases: string): Promise<Record<string, string>> => {
  const query = encodeURIComponent(`reid:(${releases.split(",").join(" OR ")})`);
  const found = await musicbrainz(`release?limit=100&query=${query}`);
  const withAlbum = (found?.releases ?? []).filter((release: any) => release["release-group"]?.id);
  return Object.fromEntries(withAlbum.map((release: any) => [release.id, release["release-group"].id]));
});

/** What we know about each album, 75 per request. */
async function aboutAlbums(albums: string[]): Promise<Record<string, any>> {
  const include = encodeURIComponent("artist recording");
  const answers = await Promise.all(
    chunks(albums, 75).map((ids) =>
      listenbrainz(`metadata/release_group/?inc=${include}&release_group_mbids=${ids.join(",")}`),
    ),
  );
  return Object.assign({}, ...answers);
}

type Input = { albums: Roles; songs: Record<string, Roles>; own: string[]; notMain: string[] };

/** Titles, years and plays of the most played albums. `input` is an Input as JSON, because the cache wants text. */
const describe = cached("person-albums", MONTH, async (id: string, input: string): Promise<Work[]> => {
  const { albums: sure, songs, own, notMain } = JSON.parse(input) as Input;
  const all = [...new Set([...Object.keys(sure), ...Object.keys(songs)])];
  const plays = await listeners("album", all.slice(0, 1000), "plays");
  const most = all.sort((a, b) => (plays[b] ?? 0) - (plays[a] ?? 0)).slice(0, MOST);
  const about = await aboutAlbums(most);

  // Only an artist's own list says which records are live or compilations. Known albums need no check.
  const inIndex = new Set(knownPerson(id)?.works.map((work) => work.id));
  const open = most.filter((album) => !inIndex.has(album) && !own.includes(album) && !notMain.includes(album));
  const firstArtists = new Set<string | undefined>(open.map((album) => about[album]?.artist?.artists?.[0]?.artist_mbid));
  const toAsk = [...firstArtists].filter(
    (artist): artist is string => Boolean(artist) && artist !== VARIOUS_ARTISTS && artist !== id,
  );
  const theirs = await ownAlbums(toAsk);
  const main = new Set([...own, ...theirs.main.keys()]);
  const listed = new Set([...notMain, ...theirs.all]);

  /** Live, a compilation and the like, or by "Various Artists". */
  const isLeftOut = (album: string) => {
    if (inIndex.has(album)) return false;
    const artists: any[] = about[album]?.artist?.artists ?? [];
    const isVarious = artists.some((artist) => artist.artist_mbid === VARIOUS_ARTISTS);
    return isVarious || (listed.has(album) && !main.has(album));
  };

  return most.flatMap((album): Work[] => {
    const group = about[album]?.release_group;
    if (!group?.name || !isMainAlbum(group.type, []) || isLeftOut(album)) return [];
    // A live version of a song doesn't put anyone on the studio album: it must be this very recording
    const discs: any[] = about[album].recording?.mediums ?? [];
    const tracks: string[] = discs.flatMap((disc) => (disc.tracks ?? []).map((track: any) => track.recording_mbid));
    const played = tracks.filter((track) => songs[album]?.[track]);
    if (!sure[album] && !played.length) return [];
    const year = Number(group.date?.slice(0, 4));
    const roles = ordered([...(sure[album] ?? []), ...played.flatMap((track) => songs[album]![track]!)]);
    return [
      {
        id: album,
        title: group.name,
        by: about[album].artist?.name ?? "",
        ...(year ? { year } : {}),
        plays: plays[album] ?? 0,
        roles: roles.length ? roles : ["main artist"],
      },
    ];
  });
});

export type Full = Person & {
  partial: boolean;
  /** There may be more than we list */
  more: boolean;
};

/** All albums of a person. `partial` if some were still missing shortly before `until`; they are there next time. */
export async function getPerson(id: string, until: number): Promise<Full | null> {
  const found = await getCreditsOf(id);
  if (!found) return null;
  const albums = collect();
  for (const [album, roles] of Object.entries(found.albums)) albums.add(album, roles);
  for (const work of knownPerson(id)?.works ?? []) albums.add(work.id, work.roles);

  // Two requests at most: beyond 200 releases it's nearly always the same albums again
  const releases = chunks(Object.keys(found.releases).sort().slice(0, 200), 100);
  // Describing the albums takes about two seconds
  const answers = await Promise.all(
    releases.map((ids) => inTime(albumsOf(ids.join(",")), until - 2500).catch(() => undefined)),
  );
  for (const albumOfRelease of answers) {
    for (const [release, album] of Object.entries(albumOfRelease ?? {})) {
      albums.add(album, found.releases[release] ?? []);
    }
  }

  const input: Input = { albums: albums.done(), songs: found.songs, own: found.own, notMain: found.notMain };
  const works = await describe(id, JSON.stringify(input));
  const all = new Set([...Object.keys(input.albums), ...Object.keys(found.songs)]);
  return {
    name: found.name,
    artist: found.own.length > 0,
    works,
    partial: answers.includes(undefined),
    more: all.size > MOST,
  };
}

/* ---------- Links in the credits ---------- */

/** Who of these people has records of their own, other than this album. One request for all of them. */
const withOwnAlbums = cached("own-albums", MONTH, async (album: string, ids: string): Promise<string[]> => {
  const { main } = await ownAlbums(ids.split(","));
  return [...new Set([...main].filter(([id]) => id !== album).map(([, own]) => own.artist))];
});

const onAnother = (person: string, album: string) => knownPerson(person)?.works.some((work) => work.id !== album) ?? false;

/** People with at least one other album. Only they get a link. */
export async function linkable(album: string, ids: string[]): Promise<Set<string>> {
  const known = ids.filter((id) => onAnother(id, album));
  const rest = ids.filter((id) => !known.includes(id)).sort();
  return new Set([...known, ...(rest.length ? await withOwnAlbums(album, rest.join(",")) : [])]);
}

/** The ones we can name without asking anyone. */
export const linkableNow = (album: string, ids: string[]) => new Set(ids.filter((id) => onAnother(id, album)));
