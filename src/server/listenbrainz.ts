// Asks ListenBrainz for names, songs and how often something is played.
// Used by music.ts, people.ts and search.ts.
import "server-only";
import { USER_AGENT } from "@/lib/site";

const BASE = process.env.LISTENBRAINZ_URL ?? "https://api.listenbrainz.org/1";
const LABS = "https://labs.api.listenbrainz.org";

async function get(url: string, token: boolean, body?: object): Promise<any> {
  const headers: Record<string, string> = { "User-Agent": USER_AGENT, ...(body ? { "Content-Type": "application/json" } : {}) };
  if (token && process.env.LISTENBRAINZ_TOKEN) headers.Authorization = `Token ${process.env.LISTENBRAINZ_TOKEN}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { ...(body ? { method: "POST", body: JSON.stringify(body) } : {}), headers, cache: "no-store", signal: AbortSignal.timeout(6000) }).catch(() => null);
    if (res?.ok) return res.json();
    if (attempt === 2 || (res && res.status !== 429 && res.status < 500)) throw new Error(`ListenBrainz: ${res ? `HTTP ${res.status}` : "no answer"}`);
    await new Promise((r) => setTimeout(r, 1000 * Math.min(5, Number(res?.headers.get("x-ratelimit-reset-in")) || 1)));
  }
}

export const listenbrainz = (path: string) => get(`${BASE}/${path}`, true);

const ALGORITHM = "session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30";
export const similarArtists = (id: string) => get(`${LABS}/similar-artists/json?artist_mbids=${id}&algorithm=${ALGORITHM}`, false);

/** Listener or play counts on ListenBrainz for artists or albums. */
export async function listeners(kind: "artist" | "album", ids: string[], count: "people" | "plays" = "people"): Promise<Record<string, number>> {
  const [path, key] = kind === "artist" ? ["artist", "artist_mbid"] : ["release-group", "release_group_mbid"];
  const rows: any[] = await get(`${BASE}/popularity/${path}`, true, { [`${key}s`]: ids });
  return Object.fromEntries(rows.map((r) => [r[key!], (count === "people" ? r.total_user_count : r.total_listen_count) ?? 0]));
}

/** The album each song is from. Songs ListenBrainz doesn't know are left out. */
export async function recordingAlbums(ids: string[]): Promise<Record<string, [album: string, title: string]>> {
  const found = await get(`${BASE}/metadata/recording/`, true, { recording_mbids: ids, inc: "release" });
  return Object.fromEntries(Object.entries<any>(found).flatMap(([id, r]) => (r.release?.release_group_mbid ? [[id, [r.release.release_group_mbid, r.release.name ?? ""]]] : [])));
}
