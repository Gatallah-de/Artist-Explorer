"use client";
import { useEffect, useSyncExternalStore } from "react";
import { isSpotifyId, type Kind } from "./ids";

export type Favorite = {
  kind: Kind;
  /** MusicBrainz ID. Items not converted yet still have their Spotify ID. */
  id: string;
  title: string;
  cover?: string;
  /** When we last looked for this old item without finding it. */
  missed?: number;
};

const KEY = "ae:favorites:v2";
const OLD_KEY = "ae:favorites:v1"; // Spotify IDs. Never changed or deleted, so it stays as a backup.
const CHANGED = "ae:favorites";
const WEEK = 7 * 24 * 60 * 60 * 1000;
const EMPTY: Favorite[] = [];

const valid = (x: any): x is Favorite =>
  Boolean(x) && (x.kind === "artist" || x.kind === "album") && typeof x.id === "string" && typeof x.title === "string";

function parse(raw: string | null): Favorite[] {
  try {
    const list = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter(valid) : [];
  } catch {
    return [];
  }
}

let lastRaw: string | null | undefined;
let lastList = EMPTY;

function read(): Favorite[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY);
  } catch {}
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastList = parse(raw).map(({ kind, id, title, cover, missed }) => ({ kind, id, title, ...(cover ? { cover } : {}), ...(missed ? { missed } : {}) }));
  }
  return lastList;
}

/** Always changes what is stored right now, so tabs can't overwrite each other's list. */
function change(edit: (list: Favorite[]) => Favorite[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(edit(read())));
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(notify: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) notify(); };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGED, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGED, notify);
  };
}

const is = (kind: Kind, id: string) => (f: Favorite) => f.kind === kind && f.id === id;

export const removeFavorite = (kind: Kind, id: string) => change((list) => list.filter((f) => !is(kind, id)(f)));

/** Never changes one that is there already. */
export const addFavorite = (item: Favorite) => change((list) => (list.some(is(item.kind, item.id)) ? list : [...list, item]));

export const toggleFavorite = (item: Favorite) =>
  change((list) => (list.some(is(item.kind, item.id)) ? list.filter((f) => !is(item.kind, item.id)(f)) : [...list, item]));

/** Swaps an old item for its new version, in place and without creating doubles. */
export const replaceFavorite = (oldId: string, item: Favorite) =>
  change((list) => {
    if (!list.some(is(item.kind, oldId))) return list;
    const has = list.some(is(item.kind, item.id));
    return list.flatMap((f) => (is(item.kind, oldId)(f) ? (has ? [] : [item]) : [f]));
  });

export function useFavorites() {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

let converting = false;

/** Logs a slow conversion on the server: only times, the kind and the status, never what was saved. */
function reportSlow(kind: Kind, start: number, status: number) {
  const took = Math.round(performance.now() - start);
  // `began`: how long after opening the page this item had its turn
  if (took > 2000 || start > 6000) navigator.sendBeacon("/api/slow", JSON.stringify({ kind, took, began: Math.round(start), status }));
}

async function convert() {
  if (converting) return;
  converting = true;
  try {
    for (const f of read().filter((x) => isSpotifyId(x.id) && Date.now() - (x.missed ?? 0) > WEEK)) {
      const start = performance.now();
      const res = await fetch(`/api/resolve?${new URLSearchParams({ kind: f.kind, id: f.id, title: f.title })}`);
      reportSlow(f.kind, start, res.status);
      if (!res.ok) continue; // busy: the item keeps working through its old link, next visit tries again
      const { id, cover } = await res.json();
      if (id) replaceFavorite(f.id, { kind: f.kind, id, title: f.title, ...(cover ? { cover } : {}) });
      else change((list) => list.map((x) => (is(f.kind, f.id)(x) ? { ...x, missed: Date.now() } : x)));
    }
  } catch {
    // offline: try again on the next visit
  } finally {
    converting = false;
  }
}

/** Converts favourites saved with Spotify IDs, quietly in the background. */
export function ConvertFavorites() {
  useEffect(() => void convert(), []);
  return null;
}
