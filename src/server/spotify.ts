// Finds out which songs Spotify can play.
// Used by the pages of albums and artists for their play buttons.
import "server-only";
import { plain } from "@/lib/ids";
import { USER_AGENT } from "@/lib/site";
import { cached, MONTH } from "./cache";

const LABS = process.env.LABS_URL ?? "https://labs.api.listenbrainz.org";
const OEMBED = process.env.OEMBED_URL ?? "https://open.spotify.com/oembed";

/** Same song? Spotify often adds "Remastered 2011" or "feat. …", so most of the shorter title has to match. */
function sameTitle(a: string, b: string): boolean {
  const [x, y] = [plain(a), plain(b)].map((t) => new Set(t.split(" ").filter(Boolean))) as [Set<string>, Set<string>];
  if (!x.size || !y.size) return a.trim() === b.trim();
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.min(x.size, y.size) >= 0.75;
}

/** Asks Spotify's public oEmbed service whether a track is really there. Needs no key. */
async function isThere(id: string, title: string): Promise<boolean> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${OEMBED}?url=${encodeURIComponent(`https://open.spotify.com/track/${id}`)}`, {
      headers: { "User-Agent": USER_AGENT }, cache: "no-store", signal: AbortSignal.timeout(4000),
    }).catch(() => null);
    if (res?.ok) return sameTitle(title, String((await res.json()).title ?? ""));
    if (res?.status === 404 || res?.status === 400) return false;
    if (attempt === 1) throw new Error(`Spotify oEmbed: ${res ? `HTTP ${res.status}` : "no answer"}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

// Old records are often on Spotify only as "Changes - 2015 Remaster", and the first version may not play everywhere
const VERSIONS = ["", ...Array.from({ length: 10 }, (_, i) => 2018 - i).flatMap((y) => [` - ${y} Remaster`, ` - Remastered ${y}`])];

/** The songs of an artist or album page, as `getPlayable` wants them. */
export const songList = (songs: { title: string; album?: string | undefined }[]) => JSON.stringify(songs.map((s) => [s.title, s.album ?? ""]));

/**
 * Up to four Spotify IDs for each song, best first, or null if there is none. ListenBrainz
 * suggests them and Spotify confirms the first. `songs` is JSON: [title, album][].
 */
export const getPlayable = cached("songs", MONTH, async (artist: string, songs: string): Promise<(string[] | null)[]> => {
  const list = JSON.parse(songs) as [title: string, album: string][];
  if (!list.length) return [];
  const res = await fetch(`${LABS}/spotify-id-from-metadata/json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify(list.flatMap(([title, release_name]) => VERSIONS.map((v) => ({ artist_name: artist, release_name, track_name: title + v })))),
    cache: "no-store", signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`ListenBrainz Labs: HTTP ${res.status}`);
  const rows: any[] = await res.json();
  if (!Array.isArray(rows) || rows.length !== list.length * VERSIONS.length) throw new Error("ListenBrainz Labs: unexpected answer");
  const found: (string[] | null)[] = list.map(() => null);
  const open = list.map((_, i) => i);
  const worker = async () => {
    for (let i = open.shift(); i !== undefined; i = open.shift()) {
      const versions = rows.slice(i * VERSIONS.length, (i + 1) * VERSIONS.length).flatMap((r) => (r.spotify_track_ids ?? []).slice(0, 2));
      const ids = [...new Set<string>(versions)].filter((id) => /^\w{22}$/.test(id)).slice(0, 4);
      while (ids.length && !(await isThere(ids[0]!, list[i]![0]))) ids.shift();
      if (ids.length) found[i] = ids;
    }
  };
  await Promise.all([1, 2, 3, 4].map(worker));
  return found;
});
