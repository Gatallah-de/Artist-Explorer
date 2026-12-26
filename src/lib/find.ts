// Finds and ranks names. The server and the browser both use it, so they agree.
// Used by Search, server/search.ts and server/connections.ts.
import { plain, type Kind } from "./ids";

export type Hit = { id: string; title: string; sub?: string; cover?: string };
export type Candidate = Hit & { by?: string; variant?: boolean; people?: number };

const VARIANT_WORDS =
  /\b(live|tribute|performs|performed|plays|covers|karaoke|instrumental|piano|lullaby|remaster(ed)?|deluxe|edition|anniversary|sessions|outtakes|demos|reimagined|revisited|journey|story)\b/;

// Albums people know by another name
const NICKNAMES: Record<string, string> = { "055be730-dcad-31bf-b550-45ba9c202aa3": "white album" };

const bare = (s: string) => plain(s).replace(/^the /, "");

/** How well a result fits, plus how many people listen to it (each 1 is ten times as many). */
function score(kind: Kind, query: string, c: Candidate, people: number) {
  const q = bare(query);
  const title = bare(c.title);
  const words = q.split(" ");
  const own = new Set(title.split(" "));
  const all = new Set([...own, ...plain(c.by ?? "").split(" ")]);
  let points = Math.log10(people + 1);
  if (title === q || NICKNAMES[c.id] === q) points += 2;
  // "pink moon nick drake": the whole title, and the rest is the artist
  else if (kind === "album" && [...own].every((w) => words.includes(w)) && words.every((w) => all.has(w))) points += 2;
  else if (title.startsWith(q)) points += 0.5;
  else if (!words.every((w) => all.has(w))) points -= 2;
  if (kind === "album") {
    // An artist has about 20 times as many listeners as one of their well-known albums
    points += Math.log10(20);
    // "Weezer" means the band, not one of the albums called "Weezer"
    if (title === q && bare(c.by ?? "") === q) points -= 1;
  }
  const says = VARIANT_WORDS.exec(plain(c.title))?.[0];
  if ((c.variant || says) && !(says && words.includes(says))) points -= 1;
  return points;
}

/** Results, best first. `top` says how good the best one is, to compare artists with albums. */
export type Ranked = { hits: Hit[]; top: number; /** Without listener counts, so not worth keeping */ rough?: boolean };

export function best(kind: Kind, q: string, list: Candidate[], people: (c: Candidate) => number): Ranked {
  const sorted = list
    .map((c, i) => ({ c, points: score(kind, q, c, people(c)) - i / 1e4 }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 8);
  return {
    top: sorted[0]?.points ?? -9,
    hits: sorted.map(({ c: { id, title, sub, cover } }) => ({
      id,
      title,
      ...(sub ? { sub } : {}),
      ...(cover ? { cover } : {}),
    })),
  };
}

export type Row = { c: Candidate; key: string };
export const row = (c: Candidate): Row => ({
  c,
  key: ` ${plain(c.title)} ${plain(c.by ?? "")} ${NICKNAMES[c.id] ?? ""}`,
});

/** Rows in which every word of the query starts a word. */
export function matches(rows: Row[], query: string): Candidate[] {
  const words = plain(query)
    .split(" ")
    .filter(Boolean)
    .map((w) => ` ${w}`);
  return words.length ? rows.filter((r) => words.every((w) => r.key.includes(w))).map((r) => r.c) : [];
}

export type Result = { artists: Hit[]; albums: Hit[]; first: Kind };

/** The group with the best match comes first. */
export function answer(artists: Ranked, albums: Ranked): Result {
  const first = albums.top > artists.top ? "album" : "artist";
  return { artists: artists.hits.slice(0, first === "artist" ? 4 : 3), albums: albums.hits.slice(0, 6), first };
}

/** What /find.json sends: the best-known artists and albums, packed. Heard: log10 of the listeners × 20. */
export type Packed = {
  /** MusicBrainz IDs of all artists, then all albums, as 16 bytes each in base64 */
  ids: string;
  artists: string[];
  artistsHeard: number[];
  by: string[];
  albums: string[];
  albumsBy: number[];
  albumsYear: number[];
  albumsHeard: number[];
};

export function unpack(p: Packed): Record<Kind, Row[]> {
  const bytes = Uint8Array.from(atob(p.ids), (c) => c.charCodeAt(0));
  const hex = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
  const id = (n: number) => {
    let s = "";
    for (let i = 0; i < 16; i++) s += (i === 4 || i === 6 || i === 8 || i === 10 ? "-" : "") + hex[bytes[n * 16 + i]!];
    return s;
  };
  const people = (heard: number) => 10 ** (heard / 20);
  return {
    artist: p.artists.map((title, i) => row({ id: id(i), title, people: people(p.artistsHeard[i]!) })),
    album: p.albums.map((title, i) => {
      const by = p.by[p.albumsBy[i]!]!;
      const album = id(p.artists.length + i);
      const year = p.albumsYear[i];
      return row({
        id: album,
        title,
        by,
        cover: album,
        people: people(p.albumsHeard[i]!),
        sub: year ? `${by}, ${year}` : by,
      });
    }),
  };
}
