// How are they connected? Knows everyone in our list, and turns the numbers of lib/connect.ts into names.
// Used by the page How are they connected and /api/people.
import "server-only";
import bandFile from "@/data/bands.json";
import famous from "@/data/famous.json";
import data from "@/data/people.json";
import { connect, levelOf, mainRoles, type Graph, type Level } from "@/lib/connect";
import { best, matches, row, type Hit } from "@/lib/find";
import { didText, joined } from "@/lib/roles";
import { ordered } from "./people";

// Everything is in memory, so nobody has to be asked.

const albums = data.albums as unknown as [id: string, title: string, by: string, year: number][];
const { bands, ...bandData } = bandFile as unknown as {
  bands: Record<string, [name: string, members: string[]]>;
  notPeople: string[];
  leaveOut: string[];
};
const listeners = new Map((famous.artists as [string, string, number][]).map(([id, , count]) => [id, count]));

// The list has a few collections that aren't marked as such
const COLLECTION =
  /\b(greatest|golden|biggest|juke ?box|smash) hits\b|\bbest of\b|\bcollection\b|\banthology\b|\bkaraoke\b|\blive (at|in|from|on)\b|\bunplugged\b|\bsampler\b/i;
const leaveOut = new Set(bandData.leaveOut);
/** For each album: whether it may connect people. */
const counts = albums.map(([id, title, by]) => {
  const isCollection = leaveOut.has(id) || COLLECTION.test(title);
  const hasArtist = by !== "Various Artists" && by !== "[unknown]";
  return !isCollection && hasArtist;
});

/* ---------- Everyone in the list. People and albums are numbers here, their place in the lists ---------- */

/** `roles`: for each album number, what they did there. */
type Person = { id: string; name: string; roles: Map<number, string[]> };
const notPeople = new Set(bandData.notPeople);
const people: Person[] = [];
const numberOf = new Map<string, number>();

function addPerson(person: Person) {
  numberOf.set(person.id, people.length);
  people.push(person);
}

/** "3:0.5,17:2" is album 3 with roles 0 and 5, and album 17 with role 2. */
function readCredits(credits: string) {
  const roles: Person["roles"] = new Map();
  for (const credit of credits.split(",")) {
    const [albumNumber, roleNumbers] = credit.split(":") as [string, string];
    const album = Number(albumNumber);
    if (!counts[album]) continue;
    roles.set(album, roleNumbers.split(".").map((number) => data.roles[Number(number)]!));
  }
  return roles;
}

const listed = data.people as unknown as Record<string, [name: string, credits: string]>;
for (const [id, [name, credits]] of Object.entries(listed)) {
  if (!notPeople.has(id)) addPerson({ id, name, roles: readCredits(credits) });
}

/** The level that counts for someone with several roles on an album: 1 is the best one. */
const bestLevel = (roles: string[]) => Math.min(...roles.map(levelOf)) as Level;

// Singers are often missing in the credits of their own records
const soloArtists = new Map(
  (famous.artists as [string, string, number][])
    .filter(([id]) => !notPeople.has(id))
    .reverse() // of two with the same name, the better-known one stays
    .map(([id, name]) => [name, id]),
);
albums.forEach(([, , by], album) => {
  const id = soloArtists.get(by);
  if (!id || !counts[album]) return;
  if (!numberOf.has(id)) addPerson({ id, name: by, roles: new Map() });
  const { roles } = people[numberOf.get(id)!]!;
  const there = roles.get(album) ?? [];
  if (!there.length || bestLevel(there) > 1) roles.set(album, ["main artist", ...there]);
});

const graph: Graph = { albumsOf: [], peopleOn: albums.map(() => new Map()) };
people.forEach(({ roles }, person) => {
  const bestKnownFirst = [...roles].sort(([a], [b]) => a - b);
  const levels = bestKnownFirst.map(([album, theirs]) => [album, bestLevel(theirs)] as const);
  graph.albumsOf.push(new Map(levels));
  for (const [album, level] of levels) graph.peopleOn[album]!.set(person, level);
});

/* ---------- Names ---------- */

/** One of the two names: a band with all its members, or one person. */
type Side = { id: string; name: string; band: boolean; members: number[] };

/** The number of someone with at least one album. */
function numberWithAlbums(id: string) {
  const number = numberOf.get(id);
  return number !== undefined && people[number]!.roles.size ? number : undefined;
}

export function sideOf(id: string): Side | undefined {
  const band = bands[id];
  if (band) {
    const [name, memberIds] = band;
    const members = memberIds.flatMap((member) => numberWithAlbums(member) ?? []);
    if (members.length) return { id, name, band: true, members };
  }
  const number = numberWithAlbums(id);
  if (number === undefined) return undefined;
  return { id, name: people[number]!.name, band: false, members: [number] };
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** What someone does most, to tell people with the same name apart. */
function mostly({ roles }: Person) {
  const often = new Map<string, number>();
  for (const onAlbum of roles.values()) {
    for (const role of ordered(onAlbum)) {
      if (role !== "main artist") often.set(role, (often.get(role) ?? 0) + 1);
    }
  }
  const top = [...often]
    .sort(([, a], [, b]) => b - a)
    .slice(0, 2)
    .map(([role]) => role);
  const text = [joined(top), count(roles.size, "album")].filter(Boolean).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const rows = [...Object.keys(bands), ...people.map((p) => p.id)].flatMap((id) => {
  const side = sideOf(id);
  if (!side) return [];
  // Someone with ten albums ranks like an artist with a few thousand listeners
  const guess = people[side.members[0]!]!.roles.size * 300;
  return [row({ id, title: side.name, people: listeners.get(id) ?? guess })];
});

export const findPeople = (q: string): Hit[] =>
  best("artist", q, matches(rows, q), (c) => c.people ?? 0).hits.map(({ id, title }) => {
    const { band, members } = sideOf(id)!;
    const sub = band ? `Band, ${count(members.length, "member")}` : mostly(people[members[0]!]!);
    return { id, title, sub };
  });

const wellKnown = [...listeners]
  .sort((a, b) => b[1] - a[1])
  .map(([id]) => id)
  .filter((id) => sideOf(id))
  .slice(0, 500);

/** Two well-known names that don't meet right away. */
export function surprise(): { from: string; to: string } {
  const any = () => wellKnown[Math.floor(Math.random() * wellKnown.length)]!;
  for (let i = 0; i < 20; i++) {
    const [from, to] = [any(), any()];
    const found = from !== to && connection(from, to, 1);
    if (found && found.albums > 1 && !found.note) return { from, to };
  }
  return { from: wellKnown[0]!, to: wellKnown[1]! };
}

/* ---------- The way between two of them ---------- */

type NameStep = {
  kind: "name";
  id: string;
  name: string;
  /** The band they stand for here */ of?: string;
  band?: boolean;
};
type AlbumStep = { kind: "album"; id: string; title: string; sub: string; did: { name: string; what: string }[] };
export type Step = NameStep | AlbumStep;
export type Connection = {
  steps: Step[];
  albums: number;
  ways: number;
  note?: string;
  /** Said instead of a number */ line?: string;
};

function nameStep(person: number, side?: Side): NameStep {
  const { id, name } = people[person]!;
  return { kind: "name", id, name, ...(side?.band ? { of: side.name } : {}) };
}
const bandStep = (side: Side): NameStep => ({ kind: "name", id: side.id, name: side.name, band: true });
function albumStep(album: number, who: number[]): AlbumStep {
  const [id, title, by, year] = albums[album]!;
  const did = who.map((person) => {
    const { name, roles } = people[person]!;
    const best = mainRoles(ordered(roles.get(album) ?? []));
    return { name, what: didText(best) };
  });
  return { kind: "album", id, title, sub: [by, year].filter(Boolean).join(", "), did };
}

const NOTES: Record<Level, string | undefined> = {
  1: undefined,
  2: "No way leads only over people who play or sing. This one also needs songwriters, producers or engineers.",
  3: "No way leads only over musicians, songwriters and producers. This one also needs people from mastering or design.",
};

/** Null if there is no way, undefined if one of the two isn't in the list. */
export function connection(fromId: string, toId: string, way: number): Connection | null | undefined {
  const [from, to] = [sideOf(fromId), sideOf(toId)];
  if (!from || !to) return undefined;

  const onBothSides = from.members.filter((member) => to.members.includes(member));
  if (onBothSides.length) return overOnePerson(from, to, onBothSides, way);

  const found = connect(graph, from.members, to.members);
  if (!found) return null;
  const chain = found.chains[(way - 1) % found.chains.length]!;
  const last = chain.people.length - 1;
  const steps = chain.people.flatMap((person, i): Step[] => {
    if (i === last) return [nameStep(person, to)];
    const next = chain.people[i + 1]!;
    return [nameStep(person, i === 0 ? from : undefined), albumStep(chain.albums[i]!, [person, next])];
  });
  const note = NOTES[found.level];
  return { steps, albums: chain.albums.length, ways: found.chains.length, ...(note ? { note } : {}) };
}

/** Someone was in both bands, or one of the two is a member of the other. */
function overOnePerson(from: Side, to: Side, onBothSides: number[], way: number): Connection {
  if (from.id === to.id) {
    return { steps: [], albums: 0, ways: 1, line: "That’s the same name twice." };
  }
  const person = onBothSides[(way - 1) % onBothSides.length]!;
  const { name, roles } = people[person]!;

  /** Their best-known album with this band, if there is one. */
  const albumWith = (band: Side) => {
    const theirs = [...roles.keys()].sort((a, b) => a - b);
    const album = theirs.find((number) => albums[number]![2] === band.name);
    return album === undefined ? [] : [albumStep(album, [person])];
  };
  const steps: Step[] = [
    ...(from.band ? [bandStep(from), ...albumWith(from)] : []),
    nameStep(person),
    ...(to.band ? [...albumWith(to), bandStep(to)] : []),
  ];
  const band = from.band ? from : to;
  const line = from.band && to.band ? `${name} has been in both bands.` : `${name} has been in ${band.name}.`;
  return { steps, albums: steps.filter((step) => step.kind === "album").length, ways: onBothSides.length, line };
}
