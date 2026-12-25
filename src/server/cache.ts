import "server-only";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { AsyncLocalStorage } from "node:async_hooks";

const DAY = 60 * 60 * 24;
// CACHE_SECONDS shortens every lifetime; the outage test uses it.
const override = Number(process.env.CACHE_SECONDS) || undefined;
export const MONTH = override ?? 30 * DAY;
export const YEAR = override ?? 365 * DAY;
export const WEEK = override ?? 7 * DAY;

type Loaders = { aeLoaders?: Record<string, (...args: string[]) => Promise<unknown>> };

// Next builds cache keys from this function's source text. It only touches globalThis, so the
// text stays the same between builds and a deployment doesn't empty the cache.
const call = (name: string, ...args: string[]) => (globalThis as Loaders).aeLoaders![name]!(...args);

const running = new Map<string, Promise<unknown>>();

// Set while we only look whether something is in the cache
const looking = new AsyncLocalStorage<{ missing: boolean }>();

/**
 * True if everything `run` needs is in the cache and still fresh. Asks no other service:
 * a missing or old result would call its loader, and that stops here.
 */
export async function isCached(run: () => Promise<unknown>): Promise<boolean> {
  const look = { missing: false };
  const found = await looking.run(look, run).catch(() => null);
  return !look.missing && found !== null;
}

/**
 * Keeps results across requests and deployments. After `seconds` the old result is
 * still served while a new one loads, and it stays if that fails. So `load` must
 * throw on errors, and return null only when something really doesn't exist.
 */
export function cached<A extends string[], T>(name: string, seconds: number, load: (...args: A) => Promise<T>) {
  ((globalThis as Loaders).aeLoaders ??= {})[name] = async (...args: string[]) => {
    const look = looking.getStore();
    if (look) {
      look.missing = true;
      throw new Error("not in the cache");
    }
    return load(...(args as A));
  };
  // Raise v1 when the shape of the stored data changes
  const stored = unstable_cache(call, ["v1", name], { revalidate: seconds });
  return (...args: A): Promise<T> => {
    if (looking.getStore()) return stored(name, ...args) as Promise<T>;
    const key = JSON.stringify([name, args]);
    const current = running.get(key) as Promise<T> | undefined;
    if (current) return current;
    const next = (stored(name, ...args) as Promise<T>).finally(() => running.delete(key));
    running.set(key, next);
    return next;
  };
}

/** The longest anyone waits before seeing "Try again": 8 seconds, minus the way there and back. */
export const PATIENCE = 7500;

/**
 * When a page has to be finished. A page reached through an old link gets only the time the
 * lookup has left over: `by` is the end of that wait, passed on in the address.
 */
export function deadline(by?: string | string[]): number {
  const now = Date.now();
  const end = Number(by);
  // Much older means someone opened the address again later
  return end > now - 5000 && end < now + PATIENCE ? end : now + PATIENCE;
}

/**
 * Rejects once `until` has passed. The work itself goes on after the response,
 * so its result is usually in the cache when someone tries again.
 */
export async function inTime<T>(promise: Promise<T>, until = Date.now() + PATIENCE): Promise<T> {
  after(() => promise.then(() => undefined, (e) => console.error("Not loaded:", e instanceof Error ? e.message : e)));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("took too long")), Math.max(0, until - Date.now()));
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** Resolves to undefined if the promise needs longer than `ms`. Errors are left to later awaits. */
export async function within<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([
    promise.catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), ms)),
  ]);
}
