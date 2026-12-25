"use client";
import { useState } from "react";
import { extract, SIDE } from "./palette";
import { inkOn, type Palette, type Palettes } from "./colours";

/**
 * The movement between two pages: the clicked cover glides to its place on the next page while
 * the new colour spreads from it. Going back runs the same thing in reverse.
 * Only transform and opacity are animated, so the browser can do it without layout work.
 */

const GLIDE = 450;
const EASE = "cubic-bezier(.5, 0, .15, 1)"; // soft start, softer landing
const SPREAD = 300; // the colour is ahead of the cover, because the new text waits for it
const SPREAD_CURVE = [0.4, 0, 0.2, 1] as const;
const FADE = 140;
const PATIENCE = 6000; // after this, a page that never came gives the old one back

type Box = { left: number; top: number; width: number; height: number };
type Lifted = { id: string; box: Box; copy: HTMLElement };
type Trip = { back: boolean; bg: string; cover?: Lifted | undefined; /** All covers that were in sight */ seen: Map<string, Lifted> };

let trip: Trip | undefined;
let shown = ""; // background the page has now
let running: (() => void)[] = []; // ends what still moves
let timer: ReturnType<typeof setTimeout> | undefined;
let moved = false; // someone has changed page since the site was loaded
let goingBack = false;
const clicked = new Map<string, Box>(); // address: where the cover was that people left through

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
const palettes: Palettes = {};

export const pictureOf = (id: string) => pictures.get(id);
export function keepPicture(id: string, src: string, loaded?: HTMLImageElement) {
  const width = Number(/(\d+)\.webp/.exec(src)?.[1] ?? 0);
  if ((pictures.get(id)?.width ?? 0) >= width) return;
  // Holding on to the element keeps the picture in memory, so it can be shown at once
  if (loaded) return void pictures.set(id, { src, width, img: loaded });
  const img = new Image();
  img.src = src;
  void img.decode().then(() => pictures.set(id, { src, width, img }), () => undefined);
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
/** Loads a cover before it is needed. Resolves in any case, also when there is none. */
export function fetchPicture(id: string, width: 160 | 320): Promise<void> {
  if (pictures.has(id)) return Promise.resolve();
  const img = new Image();
  if (width === 160) img.fetchPriority = "low"; // only a precaution, so everything else goes first
  img.src = `/cover/${id}/${width}.webp`;
  return img.decode().then(() => keepPicture(id, img.src, img), () => undefined);
}
export const keepPalettes = (all: Palettes) => { for (const id in all) if (all[id]) palettes[id] = all[id]; };
/** Colours from earlier pages. Not used for the first page: there the server decides. */
export const rememberedPalettes = (): Palettes => (moved ? palettes : {});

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
    canvas.style.backgroundColor = el.style.backgroundColor;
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
  for (const end of running.splice(0)) end();
}

/** Called on a click that leads to another page. `el` holds the cover, if there is one. */
export function leave(el?: Element | null, href?: string) {
  if (href && new URL(href, location.href).pathname === location.pathname) return;
  goingBack = false;
  moved = true;
  delete document.documentElement.dataset.back;
  // A button like "Open album" has no cover inside, but the one beside it shows the same album
  const beside = bigCover();
  const cover = el?.querySelector<HTMLElement>("[data-cover]") ?? (beside && href?.includes(beside.dataset.cover!) ? beside : undefined);
  if (cover instanceof HTMLImageElement && cover.complete && cover.naturalWidth && !palettes[cover.dataset.cover!]) {
    const palette = readPalette(cover);
    if (palette?.length) palettes[cover.dataset.cover!] = palette;
  }
  if (still()) return;
  stop();
  const lifted = cover && inSight(boxOf(cover)) ? lift(cover) : undefined;
  if (lifted) {
    clicked.set(here(), lifted.box);
    place(lifted.copy, lifted.box);
  }
  trip = { back: false, bg: shown, cover: lifted, seen: new Map() };
  // The old text steps back at once, so the click is felt even if the next page takes a moment
  const fade = main()?.animate({ opacity: [1, 0.15] }, { duration: 120, fill: "forwards", easing: "ease-out" });
  running.push(() => { fade?.cancel(); lifted?.copy.remove(); });
  timer = setTimeout(() => { trip = undefined; stop(); }, PATIENCE);
}

/** The browser's back and forward buttons. The old page is still there at this moment. */
export function leaveBack() {
  goingBack = true;
  moved = true;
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
  timer = setTimeout(() => { trip = undefined; }, PATIENCE);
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
  const far = (el: HTMLElement) => Math.hypot(...centre(boxOf(el)).map((v, i) => v - centre(was)[i]!) as [number, number]) + Math.abs(boxOf(el).width - was.width);
  return all.sort((a, b) => far(a) - far(b))[0];
}

/** Called when the next page is in the document, before it is painted. */
export function arrive() {
  const now = trip;
  if (!now) return;
  trip = undefined;
  stop();
  // The new text waits, invisible, until its background is there
  const show = holdText(pageParts());
  // The browser needs a moment to scroll back to where people were
  if (now.back) requestAnimationFrame(() => show(run(now)));
  else show(run(now));
}

/** Hides text and returns what shows it again, after so many milliseconds. */
function holdText(parts: HTMLElement[]) {
  const text = parts.map((el) => el.animate({ opacity: [0, 1] }, { duration: 110, fill: "backwards", easing: "ease-out" }));
  text.forEach((a) => a.pause());
  running.push(() => text.forEach((a) => a.cancel()));
  return (delay: number) => text.forEach((a) => { a.effect!.updateTiming({ delay }); a.play(); });
}

/** Starts the movement. Returns when the new background is behind all text. */
function run(now: Trip): number {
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
  const wait = now.bg && now.bg !== shown ? spread(now.bg, shown, reverse ? end : start, reverse) : 0;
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

/** Distance from a point to the nearest text in sight. */
function nearestText(x: number, y: number) {
  let near = Infinity;
  for (const el of document.querySelectorAll("#main :is(h1, h2, p, b, small, button), .top a")) {
    const b = el.getBoundingClientRect();
    if (!inSight(b)) continue;
    near = Math.min(near, Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)));
  }
  return near;
}

/** A circle of the new colour grows from the cover. In reverse, the old one shrinks into it. Returns when it has passed all text. */
function spread(old: string, next: string, at: Box | undefined, reverse: boolean): number {
  if (!at) return fade(old);
  const [x, y] = centre(at);
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 8;
  const size = 512; // drawn small and scaled up, which is cheap and gives a soft edge
  const layer = document.createElement("div");
  layer.className = "wash";
  if (!reverse) layer.style.background = old;
  const circle = document.createElement("i");
  Object.assign(circle.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px`, background: reverse ? old : next });
  layer.append(circle);
  document.body.append(layer);
  const least = Math.min(at.width, at.height) * 0.45;
  const small = `scale(${least / (size / 2)})`;
  const full = `scale(${radius / (size / 2)})`;
  const grow = circle.animate({ transform: reverse ? [full, small] : [small, full] }, { duration: SPREAD, easing: `cubic-bezier(${SPREAD_CURVE})`, fill: "both" });
  finish(grow, layer);
  const edge = 14; // scaled up, the edge is a little soft
  const far = reverse ? radius - nearestText(x, y) + edge : radius - least;
  return SPREAD * timeAt(Math.min(1, far / (radius - least)), SPREAD_CURVE);
}

function fade(old: string): number {
  const layer = document.createElement("div");
  layer.className = "wash";
  layer.style.background = old;
  document.body.append(layer);
  finish(layer.animate({ opacity: [1, 0] }, { duration: FADE, easing: "ease-out", fill: "both" }), layer);
  return FADE;
}

function finish(animation: Animation, layer: HTMLElement) {
  animation.onfinish = () => layer.remove();
  running.push(() => { animation.onfinish = null; animation.cancel(); layer.remove(); });
}

/** The page has a new background. Between pages it spreads from the cover, otherwise it fades. */
export function recolour(bg: string) {
  const old = shown;
  if (old === bg) return;
  shown = bg;
  if (!old || trip || still()) return;
  const wait = fade(old);
  // From dark to light or back, the text would be unreadable on the way
  if (inkOn(old) !== inkOn(bg)) holdText([...document.querySelectorAll<HTMLElement>(".top, footer, #main :is(.say, .caption, .part, .plain)")])(wait);
}

/* ---------- Coming back to a page as it was left ---------- */

const kept = new Map<string, unknown>();

/** Like useState, but keeps its value for when someone returns with the back button. */
export function useKept<T>(name: string, first: T): [T, (value: T) => void] {
  const [key] = useState(() => (typeof location === "undefined" ? name : `${location.pathname} ${name}`));
  const [value, setValue] = useState<T>(() => (goingBack && kept.has(key) ? (kept.get(key) as T) : first));
  return [value, (next) => { kept.set(key, next); setValue(next); }];
}
