// Finds the shortest chain of people and shared albums between two people or bands. Knows only numbers, no names.
// Used by server/connections.ts. The address of a result is also used by Connect and Examples.

const LAST =
  /^(mastering|assistant mastering|lacquer cut|design.*|graphic design|art direction|artwork|illustration|photography|creative direction|liner notes|video.*|premiere|artists and repertoire|translator|compiler|misc|production coordinator|audio director|instrument technician)$/;
const STUDIO =
  /^(composer|lyricist|writer|orchestrator|conductor|chorus master|editor|assistant editor|programming|assistant programming|audio|sound|mix-DJ|remixer|field recordist)$|produc|engineer|\bmix$|recording$|arranger$/;

/** 1 plays or sings, 2 wrote, produced or recorded it, 3 mastering, design and the like */
export type Level = 1 | 2 | 3;
export const levelOf = (role: string): Level => (LAST.test(role) ? 3 : STUDIO.test(role) ? 2 : 1);

/** At most three roles, what they played or sang first. */
export const mainRoles = (roles: string[]) => [...roles].sort((a, b) => levelOf(a) - levelOf(b)).slice(0, 3);

/** Albums come most listened first, so a low number is a well-known album. People and albums are numbers here. */
export type Graph = { albumsOf: Map<number, Level>[]; peopleOn: Map<number, Level>[] };
type Chain = { people: number[]; albums: number[] };
export type Found = { level: Level; chains: Chain[] };

const WAYS = 8; // more than that and nobody presses "Another way"
const KEEP = 40; // chains to choose from, per person

/** Tries with musicians only first, then with everyone from the studio, then with all others. */
export function connect(graph: Graph, from: number[], to: number[]): Found | null {
  for (const level of [1, 2, 3] as const) {
    const chains = chainsAt(graph, from, to, level);
    if (chains.length) return { level, chains };
  }
  return null;
}

/** The level up to which the credits of a person count. */
type Limit = (person: number) => number;

/** How many albums everyone is away from the start, following only the credits that count. */
function distances({ albumsOf, peopleOn }: Graph, start: number[], limit: Limit) {
  const distanceOf = new Map(start.map((person) => [person, 0]));
  const opened = new Set<number>(); // albums we have looked at
  // One round for each step away from the start
  for (let edge = start, distance = 1; edge.length; distance++) {
    const next: number[] = [];
    for (const person of edge) {
      for (const [album, level] of albumsOf[person]!) {
        if (level > limit(person) || opened.has(album)) continue;
        opened.add(album);
        for (const [other, theirLevel] of peopleOn[album]!) {
          if (theirLevel > limit(other) || distanceOf.has(other)) continue;
          distanceOf.set(other, distance);
          next.push(other);
        }
      }
    }
    edge = next;
  }
  return distanceOf;
}

/** A chain while we look for the best ones. The lower the cost, the better known its albums. */
type Way = Chain & { cost: number };

function chainsAt(graph: Graph, from: number[], to: number[], level: Level): Chain[] {
  // Whoever was asked for counts as what they are, even if they only ever produced
  const ownLimit = new Map(
    [...from, ...to].map((person) => {
      const best = Math.min(...graph.albumsOf[person]!.values());
      return [person, Math.max(level, best)];
    }),
  );
  const limit: Limit = (person) => ownLimit.get(person) ?? level;
  const distanceToEnd = distances(graph, to, limit);
  const shortest = Math.min(...from.map((person) => distanceToEnd.get(person) ?? Infinity));
  if (!Number.isFinite(shortest) || shortest < 1) return [];

  const waysFrom = wayFinder(graph, distanceToEnd, limit);
  const starts = from.filter((person) => distanceToEnd.get(person) === shortest);
  return chooseDifferent(starts.flatMap(waysFrom));
}

/** Finds the best chains from a person to the end, well-known albums first. */
function wayFinder({ albumsOf, peopleOn }: Graph, distanceToEnd: Map<number, number>, limit: Limit) {
  /** Everyone who is one step closer to the end, with the albums that lead there. */
  const closerThan = (person: number, distance: number) => {
    const closer = new Map<number, number[]>();
    for (const [album, level] of albumsOf[person]!) {
      if (level > limit(person)) continue;
      for (const [next, theirLevel] of peopleOn[album]!) {
        if (theirLevel > limit(next) || distanceToEnd.get(next) !== distance - 1) continue;
        // The two best-known albums are enough, except on the last step
        const shared = closer.get(next) ?? [];
        if (distance === 1 || shared.length < 2) closer.set(next, [...shared, album]);
      }
    }
    return closer;
  };

  const done = new Map<number, Way[]>(); // many chains pass the same people, so each is worked out once
  return function waysFrom(person: number): Way[] {
    const known = done.get(person);
    if (known) return known;
    const distance = distanceToEnd.get(person)!;
    if (distance === 0) return [{ cost: 0, people: [person], albums: [] }];
    const all: Way[] = [];
    for (const [next, shared] of closerThan(person, distance)) {
      for (const rest of waysFrom(next)) {
        for (const album of shared) {
          all.push({
            cost: rest.cost + Math.log2(20 + album),
            people: [person, ...rest.people],
            albums: [album, ...rest.albums],
          });
        }
      }
    }
    const best = all.sort((a, b) => a.cost - b.cost).slice(0, KEEP);
    done.set(person, best);
    return best;
  };
}

/** Everyone between the two ends. */
const between = ({ people }: Chain) => people.slice(1, -1);

/** The next way should lead over other people and albums, not just swap one of them. */
function chooseDifferent(ways: Way[]): Chain[] {
  let open = ways;
  const timesUsed = new Map<string, number>();
  const partsOf = (way: Way) => [...between(way).map((person) => `p${person}`), ...way.albums.map((album) => `a${album}`)];
  const costNow = (way: Way) => partsOf(way).reduce((sum, part) => sum + 4 * (timesUsed.get(part) ?? 0), 0) + way.cost;

  const chosen: Chain[] = [];
  while (chosen.length < WAYS && open.length) {
    const best = open.reduce((a, b) => (costNow(b) < costNow(a) ? b : a));
    chosen.push({ people: best.people, albums: best.albums });
    for (const part of partsOf(best)) timesUsed.set(part, (timesUsed.get(part) ?? 0) + 1);
    // Two members of a band on the same album are the same way
    const isSame = (way: Way) =>
      between(way).join() === between(best).join() && way.albums.join() === best.albums.join();
    open = open.filter((way) => !isSame(way));
  }
  return chosen;
}

/** Address of a result. */
export const connectedHref = (from: string, to: string, way = 1) =>
  `/explore/connected?from=${from}&to=${to}${way > 1 ? `&way=${way}` : ""}`;
