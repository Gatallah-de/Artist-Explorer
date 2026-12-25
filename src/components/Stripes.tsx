"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as Pointer } from "react";
import { luminance, type Palette, type Palettes } from "@/lib/colours";
import type { Kind } from "@/lib/ids";
import { askColours, fetchPicture, keepPalettes, pictureOf, wantColours } from "@/lib/motion";
import Cover from "./Cover";
import MusicLink from "./MusicLink";

export type Item = { id: string; kind?: Kind; title: string; sub?: string; cover?: string | undefined; /** Width compared to the others */ wide?: number };

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const REST = 80; // ms the mouse has to rest on a stripe before it opens
const GLIDE = 300; // ms the stripes take to their new places
const EDGE = 12; // px the mouse stays inside the open stripe when the row scrolls
const LONGEST = 150; // ms from the first touch until a stripe opens in its colours, even if its cover isn't there yet
const AHEAD = 4; // covers that load in advance at the same time
const MOST = 6; // with those the mouse has passed
const coverOf = (r: Item) => r.cover ?? (r.kind === "artist" ? undefined : r.id);

/** Loads covers, and their colours if we have none. What the mouse is on doesn't wait for the others. */
function loader() {
  const queue: string[] = [];
  let busy = 0;
  const run = async (work: () => Promise<unknown>) => {
    busy++;
    await work();
    busy--;
    next();
  };
  const next = () => {
    while (busy < AHEAD && queue.length) {
      const id = queue.shift()!;
      void run(() => fetchPicture(id, 160).then(() => askColours(id)));
    }
  };
  const now = (id: string) => void run(() => Promise.all([fetchPicture(id, 320), askColours(id)]));
  return {
    now,
    /** The mouse is passing: at once, unless it has just passed many others */
    soon(id: string) {
      if (busy < MOST) return now(id);
      const at = queue.indexOf(id);
      if (at >= 0) queue.splice(at, 1);
      queue.unshift(id);
    },
    later(ids: string[]) { queue.push(...ids); next(); },
    stop() { queue.length = 0; },
  };
}

type Props = { items: Item[]; on: string; onPick: (id: string) => void; colours: Palettes; label: string; /** Their widest covers are stored */ sharp?: boolean };

/** A row of records, each drawn in the colours of its cover. One of them is open. */
export default function Stripes({ items, on, onPick, colours, label, sharp }: Props) {
  const timer = useRef<number>(undefined);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Opens a stripe with its cover, or without if that takes too long. */
  const wanted = useRef("");
  const [covers] = useState(loader);
  const picked = useRef<"mouse" | "other">("other");
  function pick(r: Item, waited = 0) {
    const cover = coverOf(r);
    picked.current = waited ? "mouse" : "other";
    wanted.current = r.id;
    if (cover) covers.now(cover);
    if (!cover || pictureOf(cover)) return onPick(r.id);
    void Promise.race([fetchPicture(cover, 320), new Promise((go) => setTimeout(go, LONGEST - waited))]).then(() => {
      if (wanted.current === r.id) onPick(r.id);
    });
  }

  // When a stripe opens, others slide past the mouse. Only a mouse that moves opens them, and only when they have arrived.
  const gliding = useRef(0);
  const mouse = useRef({ x: -1, y: -1, over: "" });
  function move(e: Pointer, r: Item) {
    const { x, y, over } = mouse.current;
    if (e.pointerType !== "mouse" || (e.clientX === x && e.clientY === y)) return;
    const still = e.timeStamp < gliding.current;
    mouse.current = { x: e.clientX, y: e.clientY, over: still ? "" : r.id };
    if (still || over === r.id) return;
    window.clearTimeout(timer.current);
    wanted.current = "";
    if (r.id === on) return;
    const cover = coverOf(r);
    if (cover) covers.soon(cover);
    timer.current = window.setTimeout(() => pick(r, REST), REST);
  }
  function out(e: Pointer) {
    if (e.pointerType !== "mouse") return;
    window.clearTimeout(timer.current);
    mouse.current.over = wanted.current = "";
  }

  useEffect(() => {
    keepPalettes(colours);
    wantColours(items.flatMap((r) => coverOf(r) ?? []));
  }, [items, colours]);

  // Small covers of the stripes in sight, from the open one outwards, once the page itself is done.
  // Late colours keep a page loading for seconds, so this doesn't wait longer than one.
  useEffect(() => {
    const row = list.current;
    if (!row || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const seen = new IntersectionObserver((all) => {
      const now = all.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement);
      now.forEach((li) => seen.unobserve(li));
      const open = row.querySelector<HTMLElement>("[data-on]")?.offsetLeft ?? 0;
      const far = new Map(now.map((li) => [li, Math.abs(li.offsetLeft - open)]));
      covers.later(now.sort((a, b) => far.get(a)! - far.get(b)!).flatMap((li) => li.dataset.small ?? []));
    }, { rootMargin: "0px 200px" });
    const begin = () => { for (const li of row.children) seen.observe(li); };
    let wait = window.setTimeout(begin, document.readyState === "complete" ? 300 : 1000);
    const loaded = () => { clearTimeout(wait); wait = window.setTimeout(begin, 300); };
    if (document.readyState !== "complete") addEventListener("load", loaded, { once: true });
    return () => { covers.stop(); clearTimeout(wait); removeEventListener("load", loaded); seen.disconnect(); };
  }, [covers]);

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
      gliding.current = performance.now() + GLIDE;
      const timing = { duration: GLIDE, easing: "cubic-bezier(.3, 0, .1, 1)" };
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

  // Keep the open record in the middle of a row that scrolls, but never pull it away from under the mouse.
  // A new page starts with it in place.
  const settled = useRef(false);
  useEffect(() => {
    const row = list.current;
    const open = row?.querySelector<HTMLElement>("[data-on]");
    if (row && open && row.scrollWidth > row.clientWidth) {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      let left = open.offsetLeft - (row.clientWidth - open.clientWidth) / 2;
      if (picked.current === "mouse") {
        const x = open.offsetLeft - (mouse.current.x - row.getBoundingClientRect().left);
        left = Math.min(Math.max(left, x + EDGE), x + open.clientWidth - EDGE);
      }
      row.scrollTo({ left, behavior: still || !settled.current ? "auto" : "smooth" });
    }
    settled.current = true;
    picked.current = "other";
  }, [on]);

  // How the narrowest stripe compares to all the others: globals.css works out the width of the open one with it
  const wide = items.map((r) => r.wide ?? 1);
  const least = Math.min(...wide);
  const others = wide.reduce((sum, w) => sum + w, 0) - least;
  return (
    <ul ref={list} className="stripes" aria-label={label} style={{ "--gap": `${Math.min(24, 240 / items.length)}ms`, "--others": items.length - 1, "--least": others ? least / others : 0 } as CSSProperties}>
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
            onPointerEnter={(e) => move(e, r)}
            onPointerMove={(e) => move(e, r)}
            onPointerLeave={out}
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
              <Bands palette={palette} />
              {open && <Cover id={cover} title={r.title} sizes="(min-width:821px) 300px, 230px" eager decorative sharp={sharp} />}
            </MusicLink>
          </li>
        );
      })}
    </ul>
  );
}

/** The colours of a cover, dark ones on top. If they come later than the stripe, they fill in softly. */
function Bands({ palette }: { palette: Palette | null | undefined }) {
  const [late] = useState(!palette?.length);
  if (!palette?.length) return <i className="blank" />;
  return [...palette].sort((a, b) => luminance(a[0]) - luminance(b[0])).map(([hex, share], i) => <i key={i} data-late={late || undefined} style={{ background: hex, flexGrow: share }} />);
}
