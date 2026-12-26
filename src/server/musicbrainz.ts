// Asks MusicBrainz, one request per second as they want it.
// Used by music.ts, people.ts, search.ts and the nightly job.
import "server-only";
import { USER_AGENT } from "@/lib/site";

const BASE = process.env.MUSICBRAINZ_URL ?? "https://musicbrainz.org/ws/2";
// MusicBrainz allows one request per second. Only the tests, which never ask it, set this lower.
const GAP = Number(process.env.MUSICBRAINZ_GAP ?? 1100);
const GIVE_UP = 20_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let queue: Promise<unknown> = Promise.resolve();
let nextStart = 0;
let active = 0;

/** Runs requests one after another, at least GAP apart. */
function inTurn<T>(run: () => Promise<T>): Promise<T> {
  const turn = queue.then(async () => {
    await sleep(Math.max(0, nextStart - Date.now()));
    nextStart = Date.now() + GAP;
    return run();
  });
  queue = turn.catch(() => undefined);
  return turn;
}

/** Resolves once no request is waiting or running. */
export async function idle() {
  while (active > 0) await sleep(100);
}

export async function musicbrainz(path: string): Promise<any> {
  active++;
  try {
    return await request(path);
  } finally {
    active--;
  }
}

/** Null means not found. MusicBrainz is often busy (503), so those are retried until GIVE_UP. */
async function request(path: string): Promise<any> {
  const url = `${BASE}/${path}${path.includes("?") ? "&" : "?"}fmt=json`;
  const end = Date.now() + GIVE_UP;
  let problem = "no answer";
  while (Date.now() < end) {
    const res = await inTurn(async () => {
      if (Date.now() >= end) return null;
      return fetch(url, { headers: { "User-Agent": USER_AGENT }, cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null);
    });
    if (res?.ok) return res.json();
    if (res?.status === 404 || res?.status === 400) return null;
    problem = res ? `HTTP ${res.status}` : "no answer";
    await sleep(Math.min(5000, 1000 * (Number(res?.headers.get("retry-after")) || 1)));
  }
  throw new Error(`MusicBrainz: ${problem}`);
}
