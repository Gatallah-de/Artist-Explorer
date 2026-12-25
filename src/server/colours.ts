import "server-only";
import stored from "@/data/colours.json";
import { themeOf, type Palette, type Palettes } from "@/lib/colours";
import { extract } from "@/lib/extract";
import { USER_AGENT } from "@/lib/site";
import { cached, inTime, MONTH } from "./cache";

const builtIn = stored as unknown as Record<string, Palette>;

const fromCover = cached("colours", MONTH, async (id: string): Promise<Palette | null> => {
  const res = await fetch(`${process.env.COVERS_URL ?? "https://coverartarchive.org"}/release-group/${id}/front-250`, {
    headers: { "User-Agent": USER_AGENT }, cache: "no-store", signal: AbortSignal.timeout(9000),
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

/** Colours of these covers, six at a time. Never fails: what isn't there after 8 seconds is left out. */
export async function coloursOf(ids: (string | undefined)[], until?: number): Promise<Palettes> {
  const found = knownColours(ids);
  const open = [...new Set(ids)].filter((id): id is string => Boolean(id) && !found[id!]);
  const worker = async () => {
    for (let id = open.shift(); id; id = open.shift()) {
      const colours = await fromCover(id).catch(() => undefined);
      if (colours !== undefined) found[id] = colours;
    }
  };
  if (open.length) await inTime(Promise.all([1, 2, 3, 4, 5, 6].map(worker)), until).catch(() => undefined);
  return { ...found };
}
