"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as Pointer } from "react";
import { DAY, luminance, NIGHT, themeOf, visibleOn, type Palette, type Palettes } from "@/lib/colours";
import type { Kind } from "@/lib/ids";
import { askColours, fetchPicture, keepPalettes, pictureOf, wantColours } from "@/lib/motion";
import Cover from "./Cover";
import MusicLink from "./MusicLink";

export type Item = { id: string; kind?: Kind; title: string; sub?: string; cover?: string | undefined; /** Width compared to the others */ wide?: number };

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const REST = 80; // ms the mouse has to rest on a stripe before it opens
const GLIDE = 300; // ms the stripes take to their new places
const EDGE = 12; // px the mouse stays inside the open cover
const SLIM = 28; // px, the narrowest stripe: --slim in globals.css
const LONGEST = 150; // ms from the first touch until a stripe opens in its colours, even if its cover isn't there yet
const AHEAD = 4; // covers that load in advance at the same time
const MOST = 6; // with those the mouse has passed
const coverOf = (r: Item) => r.cover ?? (r.kind === "artist" ? undefined : r.id);

const between = (least: number, value: number, most: number) => Math.min(Math.max(value, least), most);

/**
 * Moves the open cover under the mouse, just far enough. The stripes on its left share the room on the left,
 * those on its right the room on the right. Where there are none, its own colours fill the gap.
 * It only sets how the free room is shared, so the row still fits when the window changes its size.
 */
function makeRoom(row: HTMLElement, x: number) {
  const all = [...row.children] as HTMLElement[];
  const at = all.findIndex((li) => li.dataset.on);
  const open = all[at];
  if (!open || row.scrollWidth > row.clientWidth) return; // every stripe is as narrow as it gets, so the cover is under the mouse
  const [before, after] = [all.slice(0, at), all.slice(at + 1)];
  const room = row.clientWidth - open.offsetWidth;
  const under = between(x + EDGE - open.offsetWidth, open.offsetLeft, x - EDGE);
  const left = between(before.length * SLIM, under, room - after.length * SLIM);
  if (left === open.offsetLeft) return;
  const share = (stripes: HTMLElement[], width: number, side: string) => {
    if (!stripes.length) {
      if (width > 0) open.dataset.fill = side;
      open.style.flexGrow = String(width);
      return;
    }
    const wide = stripes.map((li) => Number(li.style.getPropertyValue("--wide")));
    const sum = wide.reduce((a, b) => a + b, 0);
    stripes.forEach((li, i) => { li.style.flexGrow = String(((width - stripes.length * SLIM) * wide[i]!) / sum); });
  };
  share(before, left, "left");
  share(after, room - left, "right");
}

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

type Props = { items: Item[]; on: string; onPick: (id: string) => void; colours: Palettes; /** The cover that gives the page its colours */ page: Palette | null | undefined; label: string; /** Their widest covers are stored */ sharp?: boolean; /** The row may change again in a moment: no large cover yet */ waiting?: boolean };

/** A row of records, each drawn in the colours of its cover. One of them is open. */
export default function Stripes({ items, on, onPick, colours, page, label, sharp, waiting }: Props) {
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

  // Not every browser says with a click what it came from, so it is noted before
  const tapped = useRef("");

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
    const row = list.current;
    if (!row) return;
    const all = [...row.children] as HTMLElement[];
    for (const li of all) {
      li.style.flexGrow = "";
      delete li.dataset.fill;
    }
    if (picked.current === "mouse") makeRoom(row, mouse.current.x - row.getBoundingClientRect().left);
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
        left = between(x + EDGE, left, x + open.clientWidth - EDGE);
      }
      row.scrollTo({ left, behavior: still || !settled.current ? "auto" : "smooth" });
    }
    settled.current = true;
    picked.current = "other";
  }, [on]);

  const bg = page?.length ? themeOf(page).bg : undefined;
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
            onPointerEnter={(e) => move(e, r)}
            onPointerMove={(e) => move(e, r)}
            onPointerLeave={out}
            onPointerDown={(e) => { tapped.current = e.pointerType !== "mouse" && !open ? r.id : ""; }}
            onPointerCancel={() => { tapped.current = ""; }}
            onFocus={(e) => { if (e.target.matches(":focus-visible")) pick(r); }}
            onClickCapture={(e) => {
              // First tap opens the stripe, second tap opens the page
              if (tapped.current !== r.id) return;
              tapped.current = "";
              e.preventDefault();
              e.stopPropagation();
              pick(r);
            }}
          >
            <MusicLink kind={r.kind ?? "album"} id={r.id} title={r.title} sub={r.sub} cover={cover} label={[r.title, r.sub].filter(Boolean).join(", ")}>
              <Bands palette={palette} bg={bg} />
              {open && !waiting && <Cover id={cover} title={r.title} sizes="(min-width:1600px) 380px, (min-width:821px) 300px, 230px" eager decorative sharp={sharp} />}
            </MusicLink>
          </li>
        );
      })}
    </ul>
  );
}

/** Without a background, the page has the site's own colours and the device decides which. */
function paintOn(bg: string | undefined, hex: string) {
  if (bg) return { background: visibleOn(bg, hex) };
  const [day, night] = [visibleOn(DAY.bg, hex), visibleOn(NIGHT.bg, hex)];
  return day === night ? { background: day } : { "--day": day, "--night": night };
}

/** The colours of a cover, dark ones on top. If they come later than the stripe, they fill in softly. */
function Bands({ palette, bg }: { palette: Palette | null | undefined; bg: string | undefined }) {
  const [late] = useState(!palette?.length);
  if (!palette?.length) return <i className="blank" />;
  return [...palette].sort((a, b) => luminance(a[0]) - luminance(b[0])).map(([hex, share], i) => <i key={i} data-late={late || undefined} style={{ ...paintOn(bg, hex), flexGrow: share } as CSSProperties} />);
}
