import "server-only";
import { USER_AGENT } from "@/lib/site";

const BASE = process.env.LISTENBRAINZ_URL ?? "https://api.listenbrainz.org/1";
const LABS = "https://labs.api.listenbrainz.org";

async function get(url: string, token: boolean): Promise<any> {
  const headers: Record<string, string> = { "User-Agent": USER_AGENT };
  if (token && process.env.LISTENBRAINZ_TOKEN) headers.Authorization = `Token ${process.env.LISTENBRAINZ_TOKEN}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (res.ok) return res.json();
    if (attempt === 2 || (res.status !== 429 && res.status < 500)) throw new Error(`ListenBrainz: HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 1000 * Math.min(5, Number(res.headers.get("x-ratelimit-reset-in")) || 1)));
  }
}

export const listenbrainz = (path: string) => get(`${BASE}/${path}`, true);

const ALGORITHM = "session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30";
export const similarArtists = (id: string) => get(`${LABS}/similar-artists/json?artist_mbids=${id}&algorithm=${ALGORITHM}`, false);
