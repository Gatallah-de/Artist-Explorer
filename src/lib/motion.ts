"use client";
import { useState, useSyncExternalStore } from "react";
import { extract, SIDE } from "./palette";
import { bandsOf, contrast, pageInk, themeOf, type Palette, type Palettes } from "./colours";

/**
 * The movement between two pages: the clicked cover glides to its place on the next page while
 * the new colour spreads from it. Going back runs the same thing in reverse.
 * Only transform and opacity are animated, so the browser can do it without layout work.
 */

const GLIDE = 450;
const EASE = "cubic-bezier(.5, 0, .15, 1)"; // soft start, softer landing
const SPREAD = 200; // the colour is ahead of the cover, because the new text may have to wait for it
const SPREAD_BACK = 120;
const SPREAD_CURVE = [0.2, 0.6, 0.3, 1] as const;
const FADE = 140;
const TEXT = 60;
const PATIENCE = 6000; // after this, a page that never came gives the old one back

type Box = { left: number; top: number; width: number; height: number };
type Lifted = { id: string; box: Box; copy: HTMLElement };
type Trip = { back: boolean; bg: string; cover?: Lifted | undefined; /** All covers that were in sight */ seen: Map<string, Lifted> };

let trip: Trip | undefined;
let shown = ""; // background the page has now
let early: { bg: string; wash: Wash } | undefined; // the colour of the next page, on its way since the click
const running: (() => void)[] = []; // ends what still moves
let timer: ReturnType<typeof setTimeout> | undefined;
let goingBack = false;
const clicked = new Map<string, { id: string; box: Box; bg: string }>(); // address: the cover that people left through, and the colour of the page

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const here = () => location.pathname + location.search;
const main = () => document.getElementById("main");
const pageParts = () => [...document.querySelectorAll<HTMLElement>("#main, .top, footer")];
const boxOf = (el: Element): Box => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
};
const inSight = (b: Box) => b.width > 0 && b.top < innerHeight && b.top + b.height > 0 && b.left < innerWidth && b.left + b.width > 0;
const centre = (b: Box) => [b.left + b.width / 2, b.top + b.height / 2] as const;

/* ---------- What we remember of covers ---------- */

type Picture = { src: string; width: number; img: HTMLImageElement };
const pictures = new Map<string, Picture>(); // cover: the sharpest picture the browser has loaded
let palettes: Palettes = {}; // a new object with every change
const wanted = new Set<string>(); // covers whose colours are read from the picture if that is there first
const watching = new Set<() => void>();

export const widthOf = (src: string) => Number(/(\d+)\.webp/.exec(src)?.[1] ?? 0);
export const pictureOf = (id: string) => pictures.get(id);
export function keepPicture(id: string, src: string, loaded?: HTMLImageElement) {
  const width = widthOf(src);
  if ((pictures.get(id)?.width ?? 0) >= width) return;
  // Holding on to the element keeps the picture in memory, so it can be shown at once
  if (loaded) {
    pictures.set(id, { src, width, img: loaded });
    if (wanted.has(id)) readColours(id, loaded);
    return;
  }
  const img = new Image();
  img.src = src;
  void img.decode().then(() => keepPicture(id, src, img), () => undefined);
}
/** Draws a loaded picture at once, cut to a square like the covers on the page. */
export function drawCover(canvas: HTMLCanvasElement, from: HTMLImageElement | HTMLCanvasElement, width: number) {
  const [w, h] = from instanceof HTMLImageElement ? [from.naturalWidth, from.naturalHeight] : [from.width, from.height];
  const side = Math.min(w, h);
  if (!side) return;
  canvas.width = canvas.height = Math.min(640, Math.max(1, Math.round(width * devicePixelRatio)));
  // No source rectangle: with srcset, a picture's own size isn't the size of its file
  const [dw, dh] = [(canvas.width * w) / side, (canvas.width * h) / side];
  canvas.getContext("2d")!.drawImage(from, (canvas.width - dw) / 2, (canvas.width - dh) / 2, dw, dh);
}
const loading = new Map<string, Promise<void>>();
/** Loads a cover before it is needed. Resolves in any case, also when there is none. */
export function fetchPicture(id: string, width: 160 | 320): Promise<void> {
  if (pictures.has(id)) return Promise.resolve();
  const src = `/cover/${id}/${width}.webp`;
  const current = loading.get(src);
  if (current) return current;
  const img = new Image();
  if (width === 160) img.fetchPriority = "low"; // only a precaution, so everything else goes first
  img.src = src;
  const next = img.decode().then(() => keepPicture(id, img.src, img), () => undefined).finally(() => loading.delete(src));
  loading.set(src, next);
  return next;
}

/** Remembers colours and redraws what uses them. The first ones for a cover stay, so nothing changes colour twice, unless these are `sure`. */
export function keepPalettes(all: Palettes, sure = false) {
  const fresh = Object.entries(all).filter(([id, palette]) => palette?.length && palette !== palettes[id] && (sure || !palettes[id]));
  if (!fresh.length) return;
  palettes = { ...palettes, ...Object.fromEntries(fresh) };
  for (const tell of watching) tell();
}
const watch = (tell: () => void) => { watching.add(tell); return () => void watching.delete(tell); };
const NONE: Palettes = {};
/** All colours the browser knows so far. */
export const usePalettes = () => useSyncExternalStore(watch, () => palettes, () => NONE);

function readColours(id: string, img: HTMLImageElement) {
  if (!palettes[id]) keepPalettes({ [id]: readPalette(img) });
}
/** From now on the colours of these covers may also come from their pictures. */
export function wantColours(ids: string[]) {
  for (const id of ids) {
    wanted.add(id);
    const picture = pictures.get(id);
    if (picture) readColours(id, picture.img);
  }
}
const asked = new Set<string>();
/** Asks the server for the colours of one cover, unless we have them. Never fails. */
export async function askColours(id: string) {
  if (palettes[id] || asked.has(id)) return;
  asked.add(id);
  const found: Palettes = await fetch(`/api/colours?ids=${id}`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  if (id in found) keepPalettes(found);
  else asked.delete(id); // too slow this time
}

/** Reads the colours straight from a loaded picture, the same way the server does. */
function readPalette(img: HTMLImageElement): Palette | null {
  try {
    const canvas = Object.assign(document.createElement("canvas"), { width: SIDE, height: SIDE });
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.imageSmoothingQuality = "high";
    context.drawImage(img, 0, 0, SIDE, SIDE);
    const { data } = context.getImageData(0, 0, SIDE, SIDE);
    const pixels: number[][] = [];
    for (let i = 0; i < data.length; i += 4) pixels.push([data[i]!, data[i + 1]!, data[i + 2]!]);
    return extract(pixels);
  } catch {
    return null;
  }
}

/* ---------- Leaving ---------- */

/** A copy of a cover to fly with. Drawn from the picture that is already loaded, so it is there from the first frame. */
function lift(el: HTMLElement): Lifted {
  const box = boxOf(el);
  const id = el.dataset.cover ?? "";
  const loaded = el instanceof HTMLCanvasElement || (el instanceof HTMLImageElement && el.complete && el.naturalWidth) ? el : pictures.get(id)?.img;
  let copy: HTMLElement;
  if (el instanceof HTMLImageElement || el instanceof HTMLCanvasElement) {
    const canvas = document.createElement("canvas");
    if (loaded) drawCover(canvas, loaded, Math.max(box.width, 320));
    else canvas.style.background = bandsOf(palettes[id]) ?? el.style.backgroundColor;
    copy = canvas;
  } else copy = el.cloneNode(true) as HTMLElement;
  copy.className = `cover fly ${el.classList.contains("sleeve") ? "sleeve" : ""}`;
  copy.removeAttribute("data-cover");
  copy.setAttribute("aria-hidden", "true");
  return { id, box, copy };
}

/** Puts a copy on the page, in document coordinates so that it scrolls along. */
function place(copy: HTMLElement, box: Box) {
  Object.assign(copy.style, { left: `${box.left + scrollX}px`, top: `${box.top + scrollY}px`, width: `${box.width}px`, height: `${box.height}px` });
  document.body.append(copy);
}

function stop() {
  clearTimeout(timer);
  early?.wash.end();
  early = undefined;
  for (const end of running.splice(0)) end();
}

/** Called on a click that leads to another page. `el` holds the cover, if there is one. */
export function leave(el?: Element | null, href?: string) {
  if (href && new URL(href, location.href).pathname === location.pathname) return;
  goingBack = false;
  delete document.documentElement.dataset.back;
  // A button like "Open album" has no cover inside, but the one beside it shows the same album
  const beside = bigCover();
  const cover = el?.querySelector<HTMLElement>("[data-cover]") ?? (beside && href?.includes(beside.dataset.cover!) ? beside : undefined);
  if (cover instanceof HTMLImageElement && cover.complete && cover.naturalWidth) readColours(cover.dataset.cover!, cover);
  if (still()) return;
  stop();
  const lifted = cover && inSight(boxOf(cover)) ? lift(cover) : undefined;
  if (lifted) {
    clicked.set(here(), { id: lifted.id, box: lifted.box, bg: shown });
    place(lifted.copy, lifted.box);
  }
  trip = { back: false, bg: shown, cover: lifted, seen: new Map() };
  // If we know the colour of the next page, it starts to spread right now
  const palette = lifted && href?.includes(`/album/${lifted.id}`) ? palettes[lifted.id] : undefined;
  const bg = palette?.length ? themeOf(palette).bg : shown;
  if (lifted && shown && bg !== shown) early = { bg, wash: spread(shown, bg, lifted.box, false) };
  // The old text steps back at once, so the click is felt even if the next page takes a moment
  const fades = (early ? pageParts() : [main()]).map((el) => el?.animate({ opacity: [1, 0.15] }, { duration: 120, fill: "forwards", easing: "ease-out" }));
  running.push(() => { fades.forEach((a) => a?.cancel()); lifted?.copy.remove(); });
  timer = setTimeout(() => { trip = undefined; stop(); }, PATIENCE);
}

/** The browser's back and forward buttons. The old page is still there at this moment. */
export function leaveBack() {
  goingBack = true;
  document.documentElement.dataset.back = "";
  if (still()) return;
  stop();
  const seen = new Map<string, Lifted>();
  for (const el of document.querySelectorAll<HTMLElement>("#main [data-cover]")) {
    if (!inSight(boxOf(el))) continue;
    const one = lift(el);
    // The big one counts if a cover is there twice
    if (!seen.has(one.id) || one.box.width > seen.get(one.id)!.box.width) seen.set(one.id, one);
  }
  const big = bigCover();
  trip = { back: true, bg: shown, cover: big && seen.get(big.dataset.cover!), seen };
  // The colour we are going back to is known, so it can start right now
  const was = clicked.get(here());
  if (was && trip.cover?.id === was.id && was.bg !== shown) early = { bg: was.bg, wash: spread(shown, was.bg, was.box, true) };
  timer = setTimeout(() => { trip = undefined; stop(); }, PATIENCE);
}

/* ---------- Arriving ---------- */

/** The cover the page is about: the large one, or the open stripe on phones. */
function bigCover() {
  const all = document.querySelectorAll<HTMLElement>("#main .big [data-cover], #main .stripes [data-on] [data-cover]");
  return [...all].find((el) => inSight(boxOf(el)));
}

/** Where a cover belongs when going back: closest to where it was clicked. */
function placeOf(id: string) {
  const all = [...document.querySelectorAll<HTMLElement>(`#main [data-cover="${CSS.escape(id)}"]`)].filter((el) => inSight(boxOf(el)));
  const was = clicked.get(here());
  if (!was) return all[0];
  const far = (el: HTMLElement) => Math.hypot(...centre(boxOf(el)).map((v, i) => v - centre(was.box)[i]!) as [number, number]) + Math.abs(boxOf(el).width - was.box.width);
  return all.sort((a, b) => far(a) - far(b))[0];
}

/** Called when the next page is in the document, before it is painted. */
export function arrive() {
  const now = trip;
  if (!now) return;
  trip = undefined;
  const ahead = early;
  early = undefined;
  stop();
  // The new text waits, invisible, until it can be read
  const show = holdText(pageParts());
  // The browser needs a moment to scroll back to where people were
  if (now.back) requestAnimationFrame(() => show(run(now, ahead)));
  else show(run(now, ahead));
}

type Wait = (part: HTMLElement) => number;
const readable = (next: string, old: string) => contrast(pageInk(next), old) >= 4.5;

/** Hides text and returns what shows it again, each part after so many milliseconds. */
function holdText(parts: HTMLElement[]) {
  const text = parts.map((el) => el.animate({ opacity: [0, 1] }, { duration: TEXT, fill: "backwards", easing: "ease-out" }));
  text.forEach((a) => a.pause());
  running.push(() => text.forEach((a) => a.cancel()));
  return (wait: Wait) => {
    const delays = parts.map(wait);
    text.forEach((a, i) => { a.effect!.updateTiming({ delay: delays[i]! }); a.play(); });
  };
}

/** Starts the movement. Returns how long each part of the page waits for its background. */
function run(now: Trip, ahead: typeof early): Wait {
  let from = now.cover;
  let target: HTMLElement | undefined;
  let reverse = now.back;
  if (now.back) {
    target = from && placeOf(from.id);
    if (!target) {
      // The forward button: the next page is about a cover that was in sight here
      const big = bigCover();
      from = big && now.seen.get(big.dataset.cover!);
      target = from && big;
      reverse = false;
    }
  } else {
    const big = bigCover();
    if (from && big?.dataset.cover === from.id) target = big;
  }

  const start = from?.box;
  const end = target && boxOf(target);
  let old = now.bg;
  let wash = ahead?.wash;
  if (ahead && ahead.bg !== shown) {
    wash!.end(); // rare: the page has another colour than its cover led us to expect
    wash = undefined;
    old = ahead.bg;
  }
  if (!wash && old && old !== shown) wash = spread(old, shown, reverse ? end : start, reverse);
  wash?.finish();
  const wait: Wait = (part) => (!wash || readable(shown, old) ? 0 : wash.reaches(part));
  if (!from || !target || !start || !end) return wait;

  const { copy } = from;
  place(copy, end);
  // A style rule instead of the element itself: React may replace it while the page still loads
  const hide = document.createElement("style");
  const selector = `#main ${target.closest(".big") ? ".big" : target.closest(".stripes") ? ".stripes [data-on]" : ".covers"} [data-cover="${from.id}"]`;
  hide.textContent = `${selector}{opacity:0}`;
  document.head.append(hide);
  const x = start.left - end.left;
  const y = start.top - end.top;
  const glide = copy.animate(
    { transform: [`translate(${x}px, ${y}px) scale(${start.width / end.width}, ${start.height / end.height})`, "none"] },
    { duration: GLIDE, easing: EASE },
  );
  let gone = false;
  const done = () => { gone = true; hide.remove(); copy.remove(); };
  glide.onfinish = async () => {
    // The copy stays on top until the cover below it is really drawn
    const until = performance.now() + PATIENCE;
    while (!gone && performance.now() < until) {
      const el = document.querySelector(selector);
      if (el && !(el instanceof HTMLImageElement)) break;
      if (el instanceof HTMLImageElement && el.complete && el.naturalWidth && (await el.decode().then(() => true, () => false))) break;
      await new Promise(requestAnimationFrame);
    }
    if (gone) return;
    hide.remove();
    requestAnimationFrame(() => requestAnimationFrame(done));
  };
  running.push(() => { glide.onfinish = null; glide.cancel(); done(); });
  return wait;
}

/** When a cubic-bezier curve has come this far, as a share of its time. */
function timeAt(progress: number, [x1, y1, x2, y2]: readonly [number, number, number, number]) {
  const at = (u: number, a: number, b: number) => 3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u ** 2 * b + u ** 3;
  for (let u = 0; u < 1; u += 0.01) if (at(u, y1, y2) >= progress) return at(u, x1, x2);
  return 1;
}

/** Where the text of a part is, as far as it is in sight. */
function textIn(part: HTMLElement) {
  return [...part.querySelectorAll("h1, h2, p, b, small, button, nav a, .brand")].map(boxOf).filter(inSight);
}

/** A colour that spreads over the page behind its text. */
type Wash = {
  /** How many ms from now until it has reached a part of the page */ reaches: Wait;
  /** Lets it run to its end and then takes it away */ finish: () => void;
  end: () => void;
};

/** A circle of the new colour grows from the cover. In reverse, the old one shrinks into it. */
function spread(old: string, next: string, at: Box | undefined, reverse: boolean): Wash {
  if (!at) return fade(old);
  const [x, y] = centre(at);
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 8;
  const size = 512; // drawn small and scaled up, which is cheap and gives a soft edge
  const layer = document.createElement("div");
  layer.className = "wash";
  layer.style.background = reverse ? next : old;
  const circle = document.createElement("i");
  Object.assign(circle.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px`, background: reverse ? old : next });
  layer.append(circle);
  document.body.append(layer);
  const duration = reverse ? SPREAD_BACK : SPREAD;
  const least = Math.min(at.width, at.height) * 0.45;
  const small = `scale(${least / (size / 2)})`;
  const full = `scale(${radius / (size / 2)})`;
  const grow = circle.animate({ transform: reverse ? [full, small] : [small, full] }, { duration, easing: `cubic-bezier(${SPREAD_CURVE})`, fill: "both" });
  const edge = 14; // scaled up, the edge is a little soft
  return wash(grow, layer, (part) => {
    const boxes = textIn(part);
    if (!boxes.length) return 0;
    let way: number;
    if (reverse) {
      way = radius - Math.min(...boxes.map((b) => Math.hypot(Math.max(b.left - x, 0, x - b.left - b.width), Math.max(b.top - y, 0, y - b.top - b.height))));
    } else {
      // Down to the end of the screen, because more text may still arrive below
      const across = Math.max(...boxes.map((b) => Math.max(x - b.left, b.left + b.width - x)));
      way = Math.hypot(across, Math.max(...boxes.map((b) => y - b.top), part.id === "main" ? innerHeight - y : 0, ...boxes.map((b) => b.top + b.height - y))) - least;
    }
    return duration * timeAt(Math.min(1, (way + edge) / (radius - least)), SPREAD_CURVE);
  });
}

function fade(old: string): Wash {
  const layer = document.createElement("div");
  layer.className = "wash";
  layer.style.background = old;
  document.body.append(layer);
  return wash(layer.animate({ opacity: [1, 0] }, { duration: FADE, easing: "ease-out", fill: "both" }), layer, () => FADE);
}

function wash(animation: Animation, layer: HTMLElement, needs: Wait): Wash {
  const end = () => { animation.onfinish = null; animation.cancel(); layer.remove(); };
  return {
    end,
    // Counted by the clock, because it also runs on while the browser is busy. Text takes a frame to show up.
    reaches: (part) => Math.max(0, needs(part) - (animation.startTime === null ? 0 : performance.now() - Number(animation.startTime)) - 16),
    finish() {
      if (animation.playState === "finished") return end();
      animation.onfinish = end;
      running.push(end);
    },
  };
}

/** The page has a new background. Between pages it spreads from the cover, otherwise it fades and the text changes with it. */
export function recolour(bg: string) {
  const old = shown;
  if (old === bg) return;
  shown = bg;
  if (!old || trip || still()) return;
  fade(old).finish();
  // The fade starts fast: it is halfway after a third of its time, and that is when the text takes its new colour
  const ink = pageInk(old);
  if (ink !== pageInk(bg)) document.documentElement.animate({ "--ink": [ink, ink] } as PropertyIndexedKeyframes, FADE / 3);
}

/* ---------- Coming back to a page as it was left ---------- */

const kept = new Map<string, unknown>();

/** Like useState, but keeps its value for when someone returns with the back button. */
export function useKept<T>(name: string, first: T): [T, (value: T) => void] {
  const [key] = useState(() => (typeof location === "undefined" ? name : `${location.pathname} ${name}`));
  const [value, setValue] = useState<T>(() => (goingBack && kept.has(key) ? (kept.get(key) as T) : first));
  return [value, (next) => { kept.set(key, next); setValue(next); }];
}
