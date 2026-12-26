"use client";
// A row of records as stripes. One of them can be open and shows its cover.
// Used by the home page, artist pages, Favourites, shared crates and Shelf. Its helpers are in lib/stripes.ts.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as Pointer } from "react";
import { bandsOrder, DAY, NIGHT, themeOf, visibleOn, type Palette, type Palettes } from "@/lib/colours";
import type { Kind } from "@/lib/ids";
import { keepPalettes } from "@/lib/cover-colours";
import { wantsLessMotion } from "@/lib/motion/screen";
import { fetchPicture, pictureOf, wantColours } from "@/lib/pictures";
import { coverLoader, GLIDE, glide, makeRoom, placeOf, resetRoom, scrollFor, stripesOf, type Place } from "@/lib/stripes";
import Cover from "./Cover";
import MusicLink from "./MusicLink";

export type Item = {
  id: string;
  kind?: Kind;
  title: string;
  sub?: string;
  cover?: string | undefined;
  /** Width compared to the others */
  wide?: number;
};

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const REST = 80; // ms the mouse has to rest on a stripe before it opens
const LONGEST = 150; // ms from the first touch until a stripe opens in its colours, even if its cover isn't there yet
const coverOf = (record: Item) => record.cover ?? (record.kind === "artist" ? undefined : record.id);

type Props = {
  items: Item[];
  /** ID of the open one. Empty: none is open yet */
  on: string;
  onPick: (id: string) => void;
  colours: Palettes;
  /** The cover that gives the page its colours */
  page: Palette | null | undefined;
  label: string;
  /** Their widest covers are stored */
  sharp?: boolean;
  /** The row may change again in a moment: no large cover yet */
  waiting?: boolean;
};

/** A row of records, each drawn in the colours of its cover. One of them can be open. */
export default function Stripes({ items, on, onPick, colours, page, label, sharp, waiting }: Props) {
  const timer = useRef<number>(undefined);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const wanted = useRef("");
  const [covers] = useState(coverLoader);
  const picked = useRef<"mouse" | "other">("other");
  /** Opens a stripe with its cover, or without if that takes too long. */
  function pick(record: Item, waited = 0) {
    const cover = coverOf(record);
    picked.current = waited ? "mouse" : "other";
    wanted.current = record.id;
    if (cover) covers.now(cover);
    if (!cover || pictureOf(cover)) return onPick(record.id);
    const tooLong = new Promise((go) => setTimeout(go, LONGEST - waited));
    void Promise.race([fetchPicture(cover, 320), tooLong]).then(() => {
      if (wanted.current === record.id) onPick(record.id);
    });
  }

  // When a stripe opens, others slide past the mouse. Only a mouse that moves opens them, and only when they have arrived.
  const glidingUntil = useRef(0);
  const mouse = useRef({ x: -1, y: -1, over: "" });
  function move(e: Pointer, record: Item) {
    const { x, y, over } = mouse.current;
    const hasMoved = e.clientX !== x || e.clientY !== y;
    if (e.pointerType !== "mouse" || !hasMoved) return;
    const isGliding = e.timeStamp < glidingUntil.current;
    mouse.current = { x: e.clientX, y: e.clientY, over: isGliding ? "" : record.id };
    if (isGliding || over === record.id) return;
    window.clearTimeout(timer.current);
    wanted.current = "";
    if (record.id === on) return;
    const cover = coverOf(record);
    if (cover) covers.soon(cover);
    timer.current = window.setTimeout(() => pick(record, REST), REST);
  }
  /** How far the mouse is from the left edge of the row. */
  const mouseIn = (row: HTMLElement) => mouse.current.x - row.getBoundingClientRect().left;
  function out(e: Pointer) {
    if (e.pointerType !== "mouse") return;
    window.clearTimeout(timer.current);
    mouse.current.over = "";
    wanted.current = "";
  }

  // Not every browser says with a click what it came from, so it is noted before
  const tapped = useRef("");

  useEffect(() => {
    keepPalettes(colours);
    wantColours(items.flatMap((record) => coverOf(record) ?? []));
  }, [items, colours]);

  // Small covers of the stripes in sight, from the open one outwards, once the page itself is done.
  // Late colours keep a page loading for seconds, so this doesn't wait longer than one.
  useEffect(() => {
    const row = list.current;
    if (!row || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const seen = new IntersectionObserver(
      (all) => {
        const now = all.filter((entry) => entry.isIntersecting).map((entry) => entry.target as HTMLElement);
        now.forEach((stripe) => seen.unobserve(stripe));
        const open = row.querySelector<HTMLElement>("[data-on]")?.offsetLeft ?? 0;
        const distance = new Map(now.map((stripe) => [stripe, Math.abs(stripe.offsetLeft - open)]));
        const closestFirst = now.sort((a, b) => distance.get(a)! - distance.get(b)!);
        covers.later(closestFirst.flatMap((stripe) => stripe.dataset.small ?? []));
      },
      { rootMargin: "0px 200px" },
    );
    const begin = () => {
      for (const stripe of row.children) seen.observe(stripe);
    };
    let wait = window.setTimeout(begin, document.readyState === "complete" ? 300 : 1000);
    const loaded = () => {
      clearTimeout(wait);
      wait = window.setTimeout(begin, 300);
    };
    if (document.readyState !== "complete") addEventListener("load", loaded, { once: true });
    return () => {
      covers.stop();
      clearTimeout(wait);
      removeEventListener("load", loaded);
      seen.disconnect();
    };
  }, [covers]);

  // The stripes take their new places at once and glide there from the old ones, without layout work on the way
  const places = useRef<Map<string, Place>>(undefined);
  useBeforePaint(() => {
    const row = list.current;
    if (!row) return;
    resetRoom(row);
    if (picked.current === "mouse") makeRoom(row, mouseIn(row));
    const all = stripesOf(row);
    const before = places.current;
    const now = new Map(all.map((stripe) => [stripe.dataset.id!, placeOf(stripe)]));
    places.current = now;
    if (!before || all.length > 80 || wantsLessMotion()) return;
    for (const stripe of all) {
      const to = now.get(stripe.dataset.id!)!;
      const from = before.get(stripe.dataset.id!);
      if (!from || !to.width || (from.left === to.left && from.width === to.width)) continue;
      glidingUntil.current = performance.now() + GLIDE;
      glide(stripe, from, to);
    }
  }, [on]);

  // Keep the open record in the middle of a row that scrolls, but never pull it away from under the mouse.
  // A new page starts with it in place.
  const settled = useRef(false);
  useEffect(() => {
    const row = list.current;
    const open = row?.querySelector<HTMLElement>("[data-on]");
    if (row && open && row.scrollWidth > row.clientWidth) {
      const left = scrollFor(row, open, picked.current === "mouse" ? mouseIn(row) : undefined);
      const atOnce = wantsLessMotion() || !settled.current;
      row.scrollTo({ left, behavior: atOnce ? "auto" : "smooth" });
    }
    settled.current = true;
    picked.current = "other";
  }, [on]);

  const bg = page?.length ? themeOf(page).bg : undefined;
  return (
    <ul
      ref={list}
      className="stripes"
      aria-label={label}
      style={{ "--gap": `${Math.min(24, 240 / items.length)}ms` } as CSSProperties}
    >
      {items.map((record, n) => {
        const cover = coverOf(record);
        const palette = cover ? colours[cover] : null;
        const open = record.id === on;
        return (
          <li
            key={record.id}
            data-id={record.id}
            data-small={cover}
            data-on={open || undefined}
            style={{ "--wide": record.wide ?? 1, "--n": n } as CSSProperties}
            onPointerEnter={(e) => move(e, record)}
            onPointerMove={(e) => move(e, record)}
            onPointerLeave={out}
            onPointerDown={(e) => {
              tapped.current = e.pointerType !== "mouse" && !open ? record.id : "";
            }}
            onPointerCancel={() => {
              tapped.current = "";
            }}
            onFocus={(e) => {
              if (e.target.matches(":focus-visible")) pick(record);
            }}
            onClickCapture={(e) => {
              // First tap opens the stripe, second tap opens the page
              if (tapped.current !== record.id) return;
              tapped.current = "";
              e.preventDefault();
              e.stopPropagation();
              pick(record);
            }}
          >
            <MusicLink
              kind={record.kind ?? "album"}
              id={record.id}
              title={record.title}
              sub={record.sub}
              cover={cover}
              label={[record.title, record.sub].filter(Boolean).join(", ")}
            >
              <Bands palette={palette} bg={bg} />
              {open && !waiting && (
                <Cover
                  id={cover}
                  title={record.title}
                  sizes="(min-width:1600px) 380px, (min-width:821px) 300px, 230px"
                  eager
                  decorative
                  sharp={sharp}
                />
              )}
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
  return bandsOrder(palette).map(([hex, share], i) => (
    <i key={i} data-late={late || undefined} style={{ ...paintOn(bg, hex), flexGrow: share } as CSSProperties} />
  ));
}
