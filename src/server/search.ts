import "server-only";
import famous from "@/data/famous.json";
import { plain, type Kind } from "@/lib/ids";
import { cached, WEEK } from "./cache";
import { knownArtist, type Hit } from "./known";
import { listeners } from "./listenbrainz";
import { musicbrainz } from "./musicbrainz";

type Candidate = Hit & { by?: string; variant?: boolean; people?: number };

// Not music by the artist at all
const HIDDEN = new Set(["Interview", "Audiobook", "Audio drama", "Spokenword", "Field recording"]);
// Shown, but below the original album
const VARIANT = new Set(["Compilation", "Live", "Remix", "Demo", "DJ-mix", "Mixtape/Street"]);
const VARIANT_WORDS = /\b(live|tribute|performs|performed|plays|covers|karaoke|instrumental|piano|lullaby|remaster(ed)?|deluxe|edition|anniversary|sessions|outtakes|demos|reimagined|revisited|journey|story)\b/;

const artistCandidates = cached("find-artists", WEEK, async (q: string): Promise<Candidate[]> =>
  ((await musicbrainz(`artist?dismax=true&limit=50&query=${encodeURIComponent(q)}`))?.artists ?? []).map((a: any) => {
    const sub = a.disambiguation || a.area?.name;
    return { id: a.id, title: a.name, ...(sub ? { sub } : {}) };
  }));

const albumCandidates = cached("find-albums", WEEK, async (q: string): Promise<Candidate[]> =>
  ((await musicbrainz(`release-group?dismax=true&limit=100&query=${encodeURIComponent(q)}`))?.["release-groups"] ?? [])
    .filter((g: any) => (g["primary-type"] === "Album" || g["primary-type"] === "EP") && !(g["secondary-types"] ?? []).some((s: string) => HIDDEN.has(s)))
    .map((g: any) => {
      const by = (g["artist-credit"] ?? []).map((c: any) => c.name + (c.joinphrase ?? "")).join("");
      return {
        id: g.id, title: g.title, cover: g.id, by, variant: (g["secondary-types"] ?? []).some((s: string) => VARIANT.has(s)),
        sub: [by, g["first-release-date"]?.slice(0, 4)].filter(Boolean).join(", "),
      };
    }));

const popularity = cached("listeners", WEEK, async (kind: string, ids: string) => listeners(kind as Kind, ids.split(",")));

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

type Row = { c: Candidate; key: string };
const row = (c: Candidate): Row => ({ c, key: ` ${plain(c.title)} ${plain(c.by ?? "")} ${NICKNAMES[c.id] ?? ""}` });
const index: Record<Kind, Row[]> = {
  artist: (famous.artists as [string, string, number][]).map(([id, title, people]) => {
    const cover = knownArtist(id)?.cover;
    return row({ id, title, people, ...(cover ? { cover } : {}) });
  }),
  album: (famous.albums as [string, string, string, number, number][]).map(([id, title, by, year, people]) =>
    row({ id, title, by, people, cover: id, sub: year ? `${by}, ${year}` : by })),
};

const builtIn = new Map([...index.artist, ...index.album].map(({ c }) => [c.id, c.people ?? 0]));

/** Famous artists and albums in which every word of the query starts a word. */
function inIndex(kind: Kind, query: string): Candidate[] {
  const words = plain(query).split(" ").filter(Boolean);
  return words.length ? index[kind].filter((r) => words.every((w) => r.key.includes(` ${w}`))).map((r) => r.c) : [];
}

/** Results, best first. `top` says how good the best one is, to compare artists with albums. */
export type Ranked = { hits: Hit[]; top: number; /** Without listener counts, so not worth keeping */ rough?: boolean };

function best(kind: Kind, q: string, list: Candidate[], people: Record<string, number>): Ranked {
  const sorted = list
    .map((c, i) => ({ c, points: score(kind, q, c, Math.max(people[c.id] ?? 0, builtIn.get(c.id) ?? 0)) - i / 1e4 }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 8);
  return {
    top: sorted[0]?.points ?? -9,
    hits: sorted.map(({ c: { id, title, sub, cover } }) => ({ id, title, ...(sub ? { sub } : {}), ...(cover ? { cover } : {}) })),
  };
}

/** Instant suggestions from the built-in list. */
export const suggest = (kind: Kind, q: string) => best(kind, q, inIndex(kind, q), {});

export async function search(kind: Kind, input: string): Promise<Ranked> {
  const q = input.trim().toLowerCase().slice(0, 100);
  const found = await (kind === "artist" ? artistCandidates : albumCandidates)(q);
  const ids = new Set(found.map((c) => c.id));
  // Hundreds of albums are called "Blue"; the famous one may not be among those MusicBrainz returns
  const list = [...found, ...inIndex(kind, q).filter((c) => !ids.has(c.id))];
  if (!list.length) return { hits: [], top: -9 };
  // Without ListenBrainz, the built-in counts and the match decide
  const people = found.length ? await popularity(kind, [...ids].sort().join(",")).catch(() => null) : {};
  return { ...best(kind, q, list, people ?? {}), rough: !people };
}
