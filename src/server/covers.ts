// Gets covers from the Cover Art Archive, makes them smaller and keeps them.
// Used by /cover and the nightly job.
import "server-only";
import sharp from "sharp";
import { USER_AGENT } from "@/lib/site";
import { cached, isCached, within, YEAR } from "./cache";
import { storedWidths, type Width } from "./stored";

const COVERS = process.env.COVERS_URL ?? "https://coverartarchive.org";
const PATIENCE = 3500; // ms the right picture may take before a smaller one is sent
const LONGEST = 20_000; // ms it may take in the background after that

class NoCover extends Error {}

/** The first of these sizes that the archive has. Throws NoCover if it has none. */
async function fromArchive(id: string, sizes: number[], ms: number): Promise<Buffer> {
  const signal = AbortSignal.timeout(ms);
  for (const size of sizes) {
    const res = await fetch(`${COVERS}/release-group/${id}/front-${size}`, {
      headers: { "User-Agent": USER_AGENT },
      cache: "no-store",
      signal,
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status !== 404) throw new Error(`Cover Art Archive: HTTP ${res.status}`);
  }
  throw new NoCover("no cover");
}

const shrink = (picture: Buffer, width: Width) =>
  sharp(picture).resize(width, width, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();

const SOURCES: Record<Width, number[]> = { 160: [250, 500], 320: [500, 250], 640: [1200, 500, 250] };
const sourcesFor = (width: Width) => SOURCES[width];

// Pictures we are making stored covers from. All widths of a cover share one, so it is fetched once.
const originals = new Map<string, Promise<Buffer>>();
function original(id: string) {
  let picture = originals.get(id);
  if (!picture) {
    picture = fromArchive(id, sourcesFor(Math.max(...storedWidths(id)) as Width), LONGEST);
    picture.catch(() => originals.delete(id));
    originals.set(id, picture);
  }
  return picture;
}

// Throws if there is no cover, so that is never stored. The cache holds text, hence base64.
const stored = cached("cover", YEAR, async (id: string, width: string) =>
  (await shrink(await original(id), Number(width) as Width)).toString("base64"),
);
const allWidths = (id: string) => storedWidths(id).map((width) => stored(id, String(width)));

/** After a cover had to be fetched: stores its other widths too, made from the same picture. */
export async function storeRest(id: string) {
  if (!originals.has(id)) return;
  await Promise.allSettled(allWidths(id));
  originals.delete(id);
}

export type Found = { image: Buffer; /** A smaller picture, because the right one is slow */ stopgap: boolean };

/** Null: there is no cover. Throws if the archive doesn't answer. */
export async function getCover(id: string, width: Width): Promise<Found | null> {
  const right = storedWidths(id).includes(width)
    ? stored(id, String(width)).then((text) => Buffer.from(text, "base64"))
    : fromArchive(id, sourcesFor(width), LONGEST).then((picture) => shrink(picture, width));
  let missing = false;
  const image = await within(
    right.catch((e) => {
      missing = e instanceof NoCover;
      throw e;
    }),
    PATIENCE,
  );
  if (image) return { image, stopgap: false };
  if (missing) return null;
  const smaller = await fromArchive(id, width === 640 ? [500, 250] : [250], PATIENCE);
  return { image: await shrink(smaller, width), stopgap: true };
}

/** For the nightly job. Says whether the cover was still stored, and stores it if not. */
export async function checkCover(id: string): Promise<"stored" | "loaded" | "missing" | "failed"> {
  if (await isCached(() => Promise.all(allWidths(id)))) return "stored";
  try {
    await Promise.all(allWidths(id));
    return "loaded";
  } catch (e) {
    return e instanceof NoCover ? "missing" : "failed";
  } finally {
    originals.delete(id);
  }
}
