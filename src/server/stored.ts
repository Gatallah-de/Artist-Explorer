import "server-only";
import { homeRecords, knownIds } from "./known";

export type Width = 160 | 320 | 640;

/**
 * Which covers stay in the lasting cache, and in which widths. This is the only place to change it.
 * All of these take about 32 MB. Vercel doesn't say how much the free plan holds, and the music
 * data shares that space, so make this shorter if the nightly log shows covers being deleted.
 * Every other cover is only kept by the CDN, until the next deployment.
 */
const LIST = new Map<string, Width[]>([
  ...knownIds().albums.map((id) => [id, [160, 320]] as [string, Width[]]),
  ...homeRecords().map(({ id }) => [id, [160, 320, 640]] as [string, Width[]]),
]);

export const storedCovers = () => [...LIST.keys()];
export const storedWidths = (id: string): Width[] => LIST.get(id) ?? [];
