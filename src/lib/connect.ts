/** Finds the shortest chain of people and shared albums between two people or bands. */

const LAST = /^(mastering|assistant mastering|lacquer cut|design.*|graphic design|art direction|artwork|illustration|photography|creative direction|liner notes|video.*|premiere|artists and repertoire|translator|compiler|misc|production coordinator|audio director|instrument technician)$/;
const STUDIO = /^(composer|lyricist|writer|orchestrator|conductor|chorus master|editor|assistant editor|programming|assistant programming|audio|sound|mix-DJ|remixer|field recordist)$|produc|engineer|\bmix$|recording$|arranger$/;

/** 1 plays or sings, 2 wrote, produced or recorded it, 3 mastering, design and the like */
export type Level = 1 | 2 | 3;
export const levelOf = (role: string): Level => (LAST.test(role) ? 3 : STUDIO.test(role) ? 2 : 1);

/** At most three roles, what they played or sang first. */
export const mainRoles = (roles: string[]) => [...roles].sort((a, b) => levelOf(a) - levelOf(b)).slice(0, 3);

/** Albums come most listened first, so a low number is a well-known album. People and albums are numbers here. */
export type Graph = { albumsOf: Map<number, Level>[]; peopleOn: Map<number, Level>[] };
export type Chain = { people: number[]; albums: number[] };
export type Found = { level: Level; chains: Chain[] };

const WAYS = 8; // more than that and nobody presses "Another way"
const KEEP = 40; // chains to choose from, per person

export function connect(graph: Graph, from: number[], to: number[]): Found | null {
  for (const level of [1, 2, 3] as const) {
    const chains = chainsAt(graph, from, to, level);
    if (chains.length) return { level, chains };
  }
  return null;
}

/** People this many albums away from the start, following only the credits that count. */
function distances({ albumsOf, peopleOn }: Graph, start: number[], limit: (p: number) => number) {
  const far = new Map(start.map((p) => [p, 0]));
  const opened = new Set<number>();
  for (let edge = start, n = 1; edge.length; n++) {
    const next: number[] = [];
    for (const p of edge) for (const [album, level] of albumsOf[p]!) {
      if (level > limit(p) || opened.has(album)) continue;
      opened.add(album);
      for (const [q, theirs] of peopleOn[album]!) if (theirs <= limit(q) && !far.has(q)) {
        far.set(q, n);
        next.push(q);
      }
    }
    edge = next;
  }
  return far;
}

function chainsAt(graph: Graph, from: number[], to: number[], level: Level): Chain[] {
  const { albumsOf, peopleOn } = graph;
  // Whoever was asked for counts as what they are, even if they only ever produced
  const own = new Map([...from, ...to].map((p) => [p, Math.max(level, Math.min(...albumsOf[p]!.values()))]));
  const limit = (p: number) => own.get(p) ?? level;
  const left = distances(graph, to, limit);
  const length = Math.min(...from.map((p) => left.get(p) ?? Infinity));
  if (!Number.isFinite(length) || length < 1) return [];

  // The best chains from each person to the end, well-known albums first
  type Way = { cost: number; people: number[]; albums: number[] };
  const memo = new Map<number, Way[]>();
  const ways = (p: number): Way[] => {
    const there = memo.get(p);
    if (there) return there;
    const togo = left.get(p)!;
    if (togo === 0) return [{ cost: 0, people: [p], albums: [] }];
    const shared = new Map<number, number[]>(); // next person: the two best-known albums
    for (const [album, mine] of albumsOf[p]!) {
      if (mine > limit(p)) continue;
      for (const [q, theirs] of peopleOn[album]!) {
        if (theirs > limit(q) || left.get(q) !== togo - 1) continue;
        const albums = shared.get(q) ?? [];
        if (togo === 1 || albums.length < 2) shared.set(q, [...albums, album]);
      }
    }
    const all = [...shared].flatMap(([q, albums]) => ways(q).flatMap((way) => albums.map((album) => (
      { cost: way.cost + Math.log2(20 + album), people: [p, ...way.people], albums: [album, ...way.albums] }))));
    const best = all.sort((a, b) => a.cost - b.cost).slice(0, KEEP);
    memo.set(p, best);
    return best;
  };
  const open = from.filter((p) => left.get(p) === length).flatMap(ways);

  // The next way should lead over other people and albums, not just swap one of them
  const used = new Map<string, number>();
  const chosen: Chain[] = [];
  while (chosen.length < WAYS && open.length) {
    const marks = (w: Way) => [...w.people.slice(1, -1).map((p) => `p${p}`), ...w.albums.map((a) => `a${a}`)];
    const cost = (w: Way) => w.cost + marks(w).reduce((sum, m) => sum + 4 * (used.get(m) ?? 0), 0);
    const best = open.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    chosen.push({ people: best.people, albums: best.albums });
    for (const m of marks(best)) used.set(m, (used.get(m) ?? 0) + 1);
    // Two members of a band on the same album are the same way
    const same = (w: Way) => w.people.slice(1, -1).join() === best.people.slice(1, -1).join() && w.albums.join() === best.albums.join();
    for (let i = open.length - 1; i >= 0; i--) if (same(open[i]!)) open.splice(i, 1);
  }
  return chosen;
}

/** Address of a result. */
export const connectedHref = (from: string, to: string, way = 1) => `/explore/connected?from=${from}&to=${to}${way > 1 ? `&way=${way}` : ""}`;
