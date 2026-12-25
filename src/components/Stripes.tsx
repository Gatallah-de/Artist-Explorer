"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import { luminance, type Palettes } from "@/lib/colours";
import type { Kind } from "@/lib/ids";
import Cover from "./Cover";
import MusicLink from "./MusicLink";

export type Item = { id: string; kind?: Kind; title: string; sub?: string; cover?: string | undefined; /** Width compared to the others */ wide?: number };

const REST = 150; // ms the mouse has to rest on a stripe before it opens

type Props = { items: Item[]; on: string; onPick: (id: string) => void; colours: Palettes; label: string };

/** A row of records, each drawn in the colours of its cover. One of them is open. */
export default function Stripes({ items, on, onPick, colours, label }: Props) {
  const timer = useRef<number>(undefined);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Keep the open record in sight on narrow screens, without moving the page
  useEffect(() => {
    const row = list.current;
    const open = row?.querySelector<HTMLElement>("[data-on]");
    if (row && open && row.scrollWidth > row.clientWidth) {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      row.scrollTo({ left: open.offsetLeft - (row.clientWidth - open.clientWidth) / 2, behavior: still ? "auto" : "smooth" });
    }
  }, [on]);

  return (
    <ul ref={list} className="stripes" aria-label={label}>
      {items.map((r) => {
        const cover = r.cover ?? (r.kind === "artist" ? undefined : r.id);
        const palette = cover ? colours[cover] : null;
        const open = r.id === on;
        return (
          <li
            key={r.id}
            data-on={open || undefined}
            style={{ "--wide": r.wide ?? 1 } as CSSProperties}
            onPointerEnter={(e) => {
              if (e.pointerType !== "mouse") return;
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => onPick(r.id), REST);
            }}
            onPointerLeave={() => window.clearTimeout(timer.current)}
            onFocus={(e) => { if (e.target.matches(":focus-visible")) onPick(r.id); }}
            onClickCapture={(e) => {
              // First tap opens the stripe, second tap opens the page
              if (!open && (e.nativeEvent as PointerEvent).pointerType !== "mouse" && (e.nativeEvent as PointerEvent).pointerType) {
                e.preventDefault();
                e.stopPropagation();
                onPick(r.id);
              }
            }}
          >
            <MusicLink kind={r.kind ?? "album"} id={r.id} title={r.title} sub={r.sub} cover={cover} label={[r.title, r.sub].filter(Boolean).join(", ")}>
              {palette?.length
                ? [...palette].sort((a, b) => luminance(a[0]) - luminance(b[0])).map(([hex, share], i) => <i key={i} style={{ background: hex, flexGrow: share }} />)
                : <i className="blank" />}
              {open && <Cover id={cover} title={r.title} sizes="300px" eager decorative />}
            </MusicLink>
          </li>
        );
      })}
    </ul>
  );
}
