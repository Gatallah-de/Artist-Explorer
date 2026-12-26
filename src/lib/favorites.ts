"use client";
// The favourites, kept in this browser only.
// Used by FavButton, the page Favourites and SharedCrate.
import { useSyncExternalStore } from "react";
import type { Kind } from "./ids";

export type Favorite = {
  kind: Kind;
  id: string;
  title: string;
  cover?: string;
};

const KEY = "ae:favorites:v2";
const CHANGED = "ae:favorites";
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
    raw = localStorage.getItem(KEY);
  } catch {}
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastList = parse(raw).map(({ kind, id, title, cover }) => ({ kind, id, title, ...(cover ? { cover } : {}) }));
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

export function useFavorites() {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
