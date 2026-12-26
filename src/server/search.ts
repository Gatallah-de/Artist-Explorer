// Searches artists and albums in our list and at MusicBrainz.
// Used by /api/search.
import "server-only";
import famous from "@/data/famous.json";
import { best, matches, row, type Candidate, type Ranked, type Row } from "@/lib/find";
import type { Kind } from "@/lib/ids";
import { cached, WEEK } from "./cache";
import { knownArtist } from "./known";
import { listeners } from "./listenbrainz";
import { musicbrainz } from "./musicbrainz";

// Not music by the artist at all
const HIDDEN = new Set(["Interview", "Audiobook", "Audio drama", "Spokenword", "Field recording"]);
// Shown, but below the original album
const VARIANT = new Set(["Compilation", "Live", "Remix", "Demo", "DJ-mix", "Mixtape/Street"]);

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

const index: Record<Kind, Row[]> = {
  artist: (famous.artists as [string, string, number][]).map(([id, title, people]) => {
    const cover = knownArtist(id)?.cover;
    return row({ id, title, people, ...(cover ? { cover } : {}) });
  }),
  album: (famous.albums as [string, string, string, number, number][]).map(([id, title, by, year, people]) =>
    row({ id, title, by, people, cover: id, sub: year ? `${by}, ${year}` : by })),
};

const builtIn = new Map([...index.artist, ...index.album].map(({ c }) => [c.id, c.people ?? 0]));

/** Instant suggestions from the built-in list. */
export const suggest = (kind: Kind, q: string) => best(kind, q, matches(index[kind], q), (c) => c.people ?? 0);

export async function search(kind: Kind, input: string): Promise<Ranked> {
  const q = input.trim().toLowerCase().slice(0, 100);
  const found = await (kind === "artist" ? artistCandidates : albumCandidates)(q);
  const ids = new Set(found.map((c) => c.id));
  // Hundreds of albums are called "Blue"; the famous one may not be among those MusicBrainz returns
  const list = [...found, ...matches(index[kind], q).filter((c) => !ids.has(c.id))];
  if (!list.length) return { hits: [], top: -9 };
  // Without ListenBrainz, the built-in counts and the match decide
  const people = found.length ? await popularity(kind, [...ids].sort().join(",")).catch(() => null) : {};
  return { ...best(kind, q, list, (c) => Math.max(people?.[c.id] ?? 0, builtIn.get(c.id) ?? 0)), rough: !people };
}
