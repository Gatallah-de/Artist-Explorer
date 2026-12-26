"use client";
// Coming back to a page as it was left: the same stripe open, the same year, the same filter.
// Used by the home page, the artist page, the lists of albums, shared crates, Search by colour and Travel through the years.
import { useState } from "react";
import { state } from "./trip";

const kept = new Map<string, unknown>();

/** Like useState, but keeps its value for when someone returns with the back button. */
export function useKept<T>(name: string, first: T): [T, (value: T) => void] {
  const [key] = useState(() => (typeof location === "undefined" ? name : `${location.pathname} ${name}`));
  const [value, setValue] = useState<T>(() => {
    const isBack = state.goingBack && kept.has(key);
    return isBack ? (kept.get(key) as T) : first;
  });
  const keep = (next: T) => {
    kept.set(key, next);
    setValue(next);
  };
  return [value, keep];
}
