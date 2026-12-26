"use client";
// A row of stripes that gives way to the next row, with the name of the open record.
// Used by ColourSearch and Years.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Palette, Palettes } from "@/lib/colours";
import MusicLink from "./MusicLink";
import Share from "./Share";
import Stripes, { type Item } from "./Stripes";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const SETTLED = 250; // ms without a change until the open cover loads, so dragging doesn't load one at every step
const FADE = 180;

export type Found = { items: Item[]; colours: Palettes };

/** The address follows once nothing has changed for a moment. Safari allows only 100 changes in 30 seconds. */
export function useAddress(search: string | undefined) {
  useEffect(() => {
    if (!search || location.search === search) return;
    const timer = setTimeout(() => history.replaceState(null, "", search), SETTLED);
    return () => clearTimeout(timer);
  }, [search]);
}

type Props = Found & {
  /** Another name, another row */
  name: string;
  on: string;
  onPick: (id: string) => void;
  page: Palette | null | undefined;
  label: string;
};

/** A row of records that gives way softly to the next one, with the name of the open record under it. */
export default function Shelf({ name, items, colours, on, onPick, page, label }: Props) {
  const now = items.find((r) => r.id === on) ?? items[0]!;
  const [settled, setSettled] = useState(name);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(name), SETTLED);
    return () => clearTimeout(timer);
  }, [name]);

  // The row before lies on top of the new one and fades
  const box = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLElement>(undefined);
  const scrolled = useRef(0);
  useBeforePaint(() => {
    const row = box.current!.querySelector<HTMLElement>(".stripes:not(.old)")!;
    const old = before.current;
    before.current = row;
    if (!old || old === row) return;
    box.current!.dataset.changed = "";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    old.classList.add("old");
    old.inert = true;
    box.current!.append(old);
    old.scrollLeft = scrolled.current;
    scrolled.current = 0;
    const fade = old.animate({ opacity: [1, 0] }, { duration: FADE, easing: "ease-out", fill: "forwards" });
    fade.onfinish = () => old.remove();
  }, [name]);

  return (
    <>
      <div
        ref={box}
        className="shelf"
        onScrollCapture={(e) => {
          if (e.target === before.current) scrolled.current = before.current.scrollLeft;
        }}
      >
        <Stripes
          key={name}
          items={items}
          on={now.id}
          onPick={onPick}
          colours={colours}
          page={page}
          label={label}
          waiting={settled !== name}
        />
      </div>
      <div className="wrap now">
        <div>
          <h2 className="by">{now.title}</h2>
          <p>{now.sub}</p>
        </div>
        <div className="actions">
          <MusicLink kind="album" id={now.id} title={now.title} sub={now.sub} cover={now.id} className="button">
            Open album
          </MusicLink>
          <Share title={label} />
        </div>
      </div>
    </>
  );
}
