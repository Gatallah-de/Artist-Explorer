import "server-only";
import bandFile from "@/data/bands.json";
import famous from "@/data/famous.json";
import data from "@/data/people.json";
import { connect, levelOf, mainRoles, type Graph, type Level } from "@/lib/connect";
import { best, matches, row, type Hit } from "@/lib/find";
import { didText, joined } from "@/lib/roles";
import { ordered } from "./people";

/** Who is connected with whom. Everything is in memory, so nobody has to be asked. */

const albums = data.albums as unknown as [id: string, title: string, by: string, year: number][];
const { bands, ...bandData } = bandFile as unknown as { bands: Record<string, [name: string, members: string[]]>; notPeople: string[]; leaveOut: string[] };
const listeners = new Map((famous.artists as [string, string, number][]).map(([id, , count]) => [id, count]));

// The list has a few collections that aren't marked as such
const COLLECTION = /\b(greatest|golden|biggest|juke ?box|smash) hits\b|\bbest of\b|\bcollection\b|\banthology\b|\bkaraoke\b|\blive (at|in|from|on)\b|\bunplugged\b|\bsampler\b/i;
const leaveOut = new Set(bandData.leaveOut);
const counts = albums.map(([id, title, by]) => !leaveOut.has(id) && !COLLECTION.test(title) && by !== "Various Artists" && by !== "[unknown]");

type Person = { id: string; name: string; roles: Map<number, string[]> };
const notPeople = new Set(bandData.notPeople);
const people: Person[] = [];
const numberOf = new Map<string, number>();
for (const [id, [name, on]] of Object.entries(data.people as unknown as Record<string, [name: string, on: string]>)) {
  if (notPeople.has(id)) continue;
  numberOf.set(id, people.length);
  people.push({ id, name, roles: new Map(on.split(",").flatMap((part) => {
    const [at, roles] = part.split(":") as [string, string];
    return counts[Number(at)] ? [[Number(at), roles.split(".").map((r) => data.roles[Number(r)]!)] as const] : [];
  })) });
}

const highest = (roles: string[]) => Math.min(...roles.map(levelOf)) as Level;

// Singers are often missing in the credits of their own records
const solo = new Map((famous.artists as [string, string, number][]).filter(([id]) => !notPeople.has(id)).reverse().map(([id, name]) => [name, id]));
albums.forEach(([, , by], at) => {
  const id = solo.get(by);
  if (!id || !counts[at]) return;
  if (!numberOf.has(id)) {
    numberOf.set(id, people.length);
    people.push({ id, name: by, roles: new Map() });
  }
  const { roles } = people[numberOf.get(id)!]!;
  const there = roles.get(at) ?? [];
  if (!there.length || highest(there) > 1) roles.set(at, ["main artist", ...there]);
});

const graph: Graph = { albumsOf: [], peopleOn: albums.map(() => new Map()) };
people.forEach((person, n) => {
  // Best-known albums first
  const mine = [...person.roles].sort((a, b) => a[0] - b[0]).map(([at, roles]) => [at, highest(roles)] as const);
  graph.albumsOf.push(new Map(mine));
  for (const [at, level] of mine) graph.peopleOn[at]!.set(n, level);
});

/* ---------- Names ---------- */

type Side = { id: string; name: string; band: boolean; members: number[] };

export function sideOf(id: string): Side | undefined {
  const band = bands[id];
  if (band) {
    const members = band[1].flatMap((m) => { const n = numberOf.get(m); return n !== undefined && people[n]!.roles.size ? [n] : []; });
    if (members.length) return { id, name: band[0], band: true, members };
  }
  const n = numberOf.get(id);
  return n !== undefined && people[n]!.roles.size ? { id, name: people[n]!.name, band: false, members: [n] } : undefined;
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** What someone does most, to tell people with the same name apart. */
function mostly({ roles }: Person) {
  const often = new Map<string, number>();
  for (const all of roles.values()) for (const r of ordered(all)) if (r !== "main artist") often.set(r, (often.get(r) ?? 0) + 1);
  const top = [...often].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([r]) => r);
  const text = [joined(top), count(roles.size, "album")].filter(Boolean).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const rows = [...Object.keys(bands), ...people.map((p) => p.id)].flatMap((id) => {
  const side = sideOf(id);
  // Someone with ten albums ranks like an artist with a few thousand listeners
  return side ? [row({ id, title: side.name, people: listeners.get(id) ?? people[side.members[0]!]!.roles.size * 300 })] : [];
});

export const findPeople = (q: string): Hit[] =>
  best("artist", q, matches(rows, q), (c) => c.people ?? 0).hits.map(({ id, title }) => {
    const side = sideOf(id)!;
    return { id, title, sub: side.band ? `Band, ${count(side.members.length, "member")}` : mostly(people[side.members[0]!]!) };
  });

const wellKnown = [...listeners].sort((a, b) => b[1] - a[1]).map(([id]) => id).filter((id) => sideOf(id)).slice(0, 500);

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

export type NameStep = { kind: "name"; id: string; name: string; /** The band they stand for here */ of?: string; band?: boolean };
export type AlbumStep = { kind: "album"; id: string; title: string; sub: string; did: { name: string; what: string }[] };
export type Step = NameStep | AlbumStep;
export type Connection = { steps: Step[]; albums: number; ways: number; note?: string; /** Said instead of a number */ line?: string };

const nameStep = (n: number, of?: Side): NameStep => ({ kind: "name", id: people[n]!.id, name: people[n]!.name, ...(of?.band ? { of: of.name } : {}) });
const bandStep = (side: Side): NameStep => ({ kind: "name", id: side.id, name: side.name, band: true });
function albumStep(at: number, who: number[]): AlbumStep {
  const [id, title, by, year] = albums[at]!;
  return { kind: "album", id, title, sub: [by, year].filter(Boolean).join(", "), did: who.map((n) => ({ name: people[n]!.name, what: didText(mainRoles(ordered(people[n]!.roles.get(at) ?? []))) })) };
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

  // Someone who is on both sides
  const both = from.members.filter((n) => to.members.includes(n));
  if (both.length) {
    const n = both[(way - 1) % both.length]!;
    const own = (side: Side) => {
      const at = side.band ? [...people[n]!.roles.keys()].sort((a, b) => a - b).find((a) => albums[a]![2] === side.name) : undefined;
      return at === undefined ? [] : [albumStep(at, [n])];
    };
    const steps: Step[] = [...(from.band ? [bandStep(from), ...own(from)] : []), nameStep(n), ...(to.band ? [...own(to), bandStep(to)] : [])];
    const { name } = people[n]!;
    const line = from.id === to.id ? "That’s the same name twice." : from.band && to.band ? `${name} has been in both bands.` : `${name} has been in ${(from.band ? from : to).name}.`;
    return { steps: from.id === to.id ? [] : steps, albums: steps.filter((s) => s.kind === "album").length, ways: from.id === to.id ? 1 : both.length, line };
  }

  const found = connect(graph, from.members, to.members);
  if (!found) return null;
  const chain = found.chains[(way - 1) % found.chains.length]!;
  const last = chain.people.length - 1;
  const steps = chain.people.flatMap((n, i): Step[] => [
    nameStep(n, i === 0 ? from : i === last ? to : undefined),
    ...(i < last ? [albumStep(chain.albums[i]!, [n, chain.people[i + 1]!])] : []),
  ]);
  const note = NOTES[found.level];
  return { steps, albums: chain.albums.length, ways: found.chains.length, ...(note ? { note } : {}) };
}
