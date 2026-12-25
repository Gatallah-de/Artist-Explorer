"use client";
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { luminance, type Palettes } from "@/lib/colours";
import type { Kind } from "@/lib/ids";
import { fetchPicture, pictureOf } from "@/lib/motion";
import Cover from "./Cover";
import MusicLink from "./MusicLink";

export type Item = { id: string; kind?: Kind; title: string; sub?: string; cover?: string | undefined; /** Width compared to the others */ wide?: number };

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const REST = 150; // ms the mouse has to rest on a stripe before it opens
const LONGEST = 150; // ms a stripe waits for its cover; then it opens in its colours
const coverOf = (r: Item) => r.cover ?? (r.kind === "artist" ? undefined : r.id);

type Props = { items: Item[]; on: string; onPick: (id: string) => void; colours: Palettes; label: string; /** Their widest covers are stored */ sharp?: boolean };

/** A row of records, each drawn in the colours of its cover. One of them is open. */
export default function Stripes({ items, on, onPick, colours, label, sharp }: Props) {
  const timer = useRef<number>(undefined);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Opens a stripe with its cover, or without if that takes too long. */
  const wanted = useRef("");
  function pick(r: Item) {
    const cover = coverOf(r);
    wanted.current = r.id;
    if (!cover || pictureOf(cover)) return onPick(r.id);
    void Promise.race([fetchPicture(cover, 320), new Promise((go) => setTimeout(go, LONGEST))]).then(() => {
      if (wanted.current === r.id) onPick(r.id);
    });
  }

  // Small covers of the stripes in sight, a few at a time, once the page itself is done
  useEffect(() => {
    const row = list.current;
    if (!row || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const queue: string[] = [];
    let busy = 0;
    let gone = false;
    const next = () => {
      while (!gone && busy < 2 && queue.length) {
        busy++;
        void fetchPicture(queue.shift()!, 160).then(() => { busy--; next(); });
      }
    };
    const seen = new IntersectionObserver((all) => {
      for (const { isIntersecting, target } of all) {
        if (!isIntersecting) continue;
        seen.unobserve(target);
        const cover = (target as HTMLElement).dataset.small;
        if (cover) queue.push(cover);
      }
      next();
    }, { rootMargin: "0px 200px" });
    const begin = () => { for (const li of row.children) seen.observe(li); };
    let wait = 0;
    const loaded = () => { wait = window.setTimeout(begin, 300); };
    if (document.readyState === "complete") loaded();
    else addEventListener("load", loaded, { once: true });
    return () => { gone = true; clearTimeout(wait); removeEventListener("load", loaded); seen.disconnect(); };
  }, []);

  // The stripes take their new places at once and glide there from the old ones, without layout work on the way
  const places = useRef<Map<string, [left: number, width: number]>>(undefined);
  useBeforePaint(() => {
    const all = [...(list.current?.children ?? [])] as HTMLElement[];
    const before = places.current;
    const now = new Map(all.map((li) => [li.dataset.id!, [li.offsetLeft, li.offsetWidth] as [number, number]]));
    places.current = now;
    if (!before || all.length > 80 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const li of all) {
      const [left, width] = now.get(li.dataset.id!)!;
      const old = before.get(li.dataset.id!);
      if (!old || !width || (old[0] === left && old[1] === width)) continue;
      const timing = { duration: 300, easing: "cubic-bezier(.3, 0, .1, 1)" };
      const first = old[1] / width;
      li.animate({ transform: [`translateX(${old[0] - left}px) scaleX(${first})`, "none"] }, timing);
      // The cover keeps its shape while its stripe grows around it
      const steps = 24;
      li.querySelector(".cover")?.animate(
        Array.from({ length: steps + 1 }, (_, i) => {
          const scale = first ** (1 - i / steps);
          return { offset: first === 1 ? i / steps : (scale - first) / (1 - first), transform: `scaleX(${1 / scale})` };
        }),
        timing,
      );
    }
  }, [on]);

  // Keep the open record in sight on narrow screens, without moving the page. A new page starts with it in place.
  const settled = useRef(false);
  useEffect(() => {
    const row = list.current;
    const open = row?.querySelector<HTMLElement>("[data-on]");
    if (row && open && row.scrollWidth > row.clientWidth) {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      row.scrollTo({ left: open.offsetLeft - (row.clientWidth - open.clientWidth) / 2, behavior: still || !settled.current ? "auto" : "smooth" });
    }
    settled.current = true;
  }, [on]);

  return (
    <ul ref={list} className="stripes" aria-label={label} style={{ "--gap": `${Math.min(24, 240 / items.length)}ms` } as CSSProperties}>
      {items.map((r, n) => {
        const cover = coverOf(r);
        const palette = cover ? colours[cover] : null;
        const open = r.id === on;
        return (
          <li
            key={r.id}
            data-id={r.id}
            data-small={cover}
            data-on={open || undefined}
            style={{ "--wide": r.wide ?? 1, "--n": n } as CSSProperties}
            onPointerEnter={(e) => {
              if (e.pointerType !== "mouse") return;
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => pick(r), REST);
            }}
            onPointerLeave={() => window.clearTimeout(timer.current)}
            onFocus={(e) => { if (e.target.matches(":focus-visible")) pick(r); }}
            onClickCapture={(e) => {
              // First tap opens the stripe, second tap opens the page
              if (!open && (e.nativeEvent as PointerEvent).pointerType !== "mouse" && (e.nativeEvent as PointerEvent).pointerType) {
                e.preventDefault();
                e.stopPropagation();
                pick(r);
              }
            }}
          >
            <MusicLink kind={r.kind ?? "album"} id={r.id} title={r.title} sub={r.sub} cover={cover} label={[r.title, r.sub].filter(Boolean).join(", ")}>
              {palette?.length
                ? [...palette].sort((a, b) => luminance(a[0]) - luminance(b[0])).map(([hex, share], i) => <i key={i} style={{ background: hex, flexGrow: share }} />)
                : <i className="blank" />}
              {open && <Cover id={cover} title={r.title} sizes="(min-width:821px) 300px, 230px" eager decorative sharp={sharp} />}
            </MusicLink>
          </li>
        );
      })}
    </ul>
  );
}
