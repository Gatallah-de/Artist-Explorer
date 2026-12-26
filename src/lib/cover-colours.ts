"use client";
// The colours of the covers the browser knows so far, shared by the whole site.
// Used by Paint, Stripes and SharedCrate, and by the movement between pages (lib/motion).
import { useSyncExternalStore } from "react";
import type { Palettes } from "./colours";

const NONE: Palettes = {};
let palettes: Palettes = {}; // a new object with every change
const watching = new Set<() => void>();

export const coloursOfCover = (id: string) => palettes[id];

/** Remembers colours and redraws what uses them. The first ones for a cover stay, so nothing changes colour twice, unless these are `sure`. */
export function keepPalettes(all: Palettes, sure = false) {
  const fresh = Object.entries(all).filter(([id, palette]) => {
    const isNew = palette !== palettes[id];
    return palette?.length && isNew && (sure || !palettes[id]);
  });
  if (!fresh.length) return;
  palettes = { ...palettes, ...Object.fromEntries(fresh) };
  for (const tell of watching) tell();
}

function watch(tell: () => void) {
  watching.add(tell);
  return () => void watching.delete(tell);
}

/** All colours the browser knows so far. */
export const usePalettes = () => useSyncExternalStore(watch, () => palettes, () => NONE);

const asked = new Set<string>();

/** Asks the server for the colours of one cover, unless we have them. Never fails. */
export async function askColours(id: string) {
  if (palettes[id] || asked.has(id)) return;
  asked.add(id);
  const found: Palettes = await fetch(`/api/colours?ids=${id}`)
    .then((answer) => (answer.ok ? answer.json() : {}))
    .catch(() => ({}));
  if (id in found) keepPalettes(found);
  else asked.delete(id); // too slow this time
}
