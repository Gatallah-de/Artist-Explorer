// Decides which covers we keep, and how large.
// Used by covers.ts, /cover and the nightly job.
import "server-only";
import { berlinDate } from "@/lib/days";
import { recordOfTheDay } from "./days";
import { homeRecords, knownIds } from "./known";

export type Width = 160 | 320 | 640;
const WIDEST: Width[] = [160, 320, 640];

/**
 * Which covers stay in the lasting cache, and in which widths. This is the only place to change it.
 * All of these take about 32 MB. Vercel doesn't say how much the free plan holds, and the music
 * data shares that space, so make this shorter if the nightly log shows covers being deleted.
 * Every other cover is only kept by the CDN, until the next deployment.
 */
const LIST = new Map<string, Width[]>([
  ...knownIds().albums.map((id) => [id, [160, 320]] as [string, Width[]]),
  ...homeRecords().map(({ id }) => [id, WIDEST] as [string, Width[]]),
]);

const DAY = 24 * 60 * 60 * 1000;
/** Tomorrow's record too, so the nightly job has its large cover ready before midnight. */
const isOfTheDay = (id: string) => [0, DAY].some((later) => recordOfTheDay(berlinDate(Date.now() + later))[0] === id);

export const storedCovers = () => [...LIST.keys()];
export const storedWidths = (id: string): Width[] => (isOfTheDay(id) ? WIDEST : LIST.get(id) ?? []);
