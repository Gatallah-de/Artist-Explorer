// The main colours of covers: from our list, or read from the cover.
// Used by most pages and /api/colours.
import "server-only";
import stored from "@/data/colours.json";
import { themeOf, type Palette, type Palettes } from "@/lib/colours";
import { extract } from "@/lib/extract";
import { USER_AGENT } from "@/lib/site";
import { cached, inTime, MONTH } from "./cache";

const builtIn = stored as unknown as Record<string, Palette>;

const fromCover = cached("colours", MONTH, async (id: string): Promise<Palette | null> => {
  const res = await fetch(`${process.env.COVERS_URL ?? "https://coverartarchive.org"}/release-group/${id}/front-250`, {
    headers: { "User-Agent": USER_AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Cover Art Archive: HTTP ${res.status}`);
  return extract(Buffer.from(await res.arrayBuffer()));
});

/** Colours we have without asking anyone. */
export const knownColours = (ids: (string | undefined)[]): Palettes =>
  Object.fromEntries(ids.flatMap((id) => (id && builtIn[id] ? [[id, builtIn[id]]] : [])));

/** The main colour of a cover, to fill its place until it has loaded. */
export const tintOf = (id: string) => (builtIn[id] ? themeOf(builtIn[id]).bg : undefined);

const AT_ONCE = 10; // the archive takes seconds for each cover, but isn't slower with more of them

/**
 * Colours of the covers that aren't built in, one promise for each, so every one can be shown as soon as
 * it is there. They load in this order. Never fails: what isn't there after 8 seconds stays empty.
 */
export function coloursEach(ids: (string | undefined)[], until?: number): Promise<Palettes>[] {
  const open = [...new Set(ids)].filter((id): id is string => Boolean(id) && !builtIn[id!]);
  if (!open.length) return [];
  const done = new Map<string, (found: Palettes) => void>();
  const each = open.map((id) => new Promise<Palettes>((resolve) => done.set(id, resolve)));
  const worker = async () => {
    for (let id = open.shift(); id; id = open.shift()) {
      const colours = await fromCover(id).catch(() => undefined);
      done.get(id)!(colours === undefined ? {} : { [id]: colours });
    }
  };
  void inTime(Promise.all(Array.from({ length: AT_ONCE }, worker)), until)
    .catch(() => undefined)
    .finally(() => done.forEach((end) => end({})));
  return each;
}

/** Colours of all these covers together. */
export const coloursOf = async (ids: (string | undefined)[], until?: number): Promise<Palettes> =>
  Object.assign(knownColours(ids), ...(await Promise.all(coloursEach(ids, until))));
