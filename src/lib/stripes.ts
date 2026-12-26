"use client";
// What happens around a row of stripes apart from drawing it: making room for the open cover,
// gliding to new places, and loading covers in advance. Used by the component Stripes only.
import { askColours } from "./cover-colours";
import { fetchPicture } from "./pictures";

const EDGE = 12; // px the mouse stays inside the open cover
const SLIM = 28; // px, the narrowest stripe: --slim in globals.css

const between = (least: number, value: number, most: number) => Math.min(Math.max(value, least), most);

export const stripesOf = (row: HTMLElement) => [...row.children] as HTMLElement[];

/* ---------- Room for the open cover ---------- */

/** Every stripe as wide as the stylesheet says. */
export function resetRoom(row: HTMLElement) {
  for (const stripe of stripesOf(row)) {
    stripe.style.flexGrow = "";
    delete stripe.dataset.fill;
  }
}

/**
 * Moves the open cover under the mouse, just far enough. The stripes on its left share the room on the left,
 * those on its right the room on the right. Where there are none, its own colours fill the gap.
 * It only sets how the free room is shared, so the row still fits when the window changes its size.
 */
export function makeRoom(row: HTMLElement, mouseX: number) {
  const all = stripesOf(row);
  const openAt = all.findIndex((stripe) => stripe.dataset.on);
  const open = all[openAt];
  if (!open || row.scrollWidth > row.clientWidth) return; // every stripe is as narrow as it gets, so the cover is under the mouse
  const before = all.slice(0, openAt);
  const after = all.slice(openAt + 1);
  const room = row.clientWidth - open.offsetWidth;
  const underMouse = between(mouseX + EDGE - open.offsetWidth, open.offsetLeft, mouseX - EDGE);
  const left = between(before.length * SLIM, underMouse, room - after.length * SLIM);
  if (left === open.offsetLeft) return;
  shareRoom(open, before, left, "left");
  shareRoom(open, after, room - left, "right");
}

function shareRoom(open: HTMLElement, stripes: HTMLElement[], room: number, side: "left" | "right") {
  if (!stripes.length) {
    if (room > 0) open.dataset.fill = side;
    open.style.flexGrow = String(room);
    return;
  }
  const weights = stripes.map((stripe) => Number(stripe.style.getPropertyValue("--wide")));
  const allWeights = weights.reduce((a, b) => a + b, 0);
  const free = room - stripes.length * SLIM;
  stripes.forEach((stripe, i) => {
    stripe.style.flexGrow = String((free * weights[i]!) / allWeights);
  });
}

/** Where a row that scrolls has to be, so that the open cover is in the middle, but still under the mouse if there is one. */
export function scrollFor(row: HTMLElement, open: HTMLElement, mouseX: number | undefined) {
  const middle = open.offsetLeft - (row.clientWidth - open.clientWidth) / 2;
  if (mouseX === undefined) return middle;
  const atMouse = open.offsetLeft - mouseX;
  return between(atMouse + EDGE, middle, atMouse + open.clientWidth - EDGE);
}

/* ---------- Gliding ---------- */

export type Place = { left: number; width: number };
export const placeOf = (stripe: HTMLElement): Place => ({ left: stripe.offsetLeft, width: stripe.offsetWidth });

export const GLIDE = 300; // ms the stripes take to their new places
const STEPS = 24;

/** The stripe is in its new place already and glides there from the old one, without layout work on the way. */
export function glide(stripe: HTMLElement, from: Place, to: Place) {
  const timing = { duration: GLIDE, easing: "cubic-bezier(.3, 0, .1, 1)" };
  const firstScale = from.width / to.width;
  stripe.animate({ transform: [`translateX(${from.left - to.left}px) scaleX(${firstScale})`, "none"] }, timing);
  // The cover keeps its shape while its stripe grows around it
  const frames = Array.from({ length: STEPS + 1 }, (_, step) => {
    const scale = firstScale ** (1 - step / STEPS);
    const offset = firstScale === 1 ? step / STEPS : (scale - firstScale) / (1 - firstScale);
    return { offset, transform: `scaleX(${1 / scale})` };
  });
  stripe.querySelector(".cover")?.animate(frames, timing);
}

/* ---------- Covers in advance ---------- */

const AHEAD = 4; // covers that load in advance at the same time
const MOST = 6; // with those the mouse has passed

/** Loads covers, and their colours if we have none. What the mouse is on doesn't wait for the others. */
export function coverLoader() {
  const queue: string[] = [];
  let busy = 0;

  async function run(work: () => Promise<unknown>) {
    busy++;
    await work();
    busy--;
    next();
  }
  function next() {
    while (busy < AHEAD && queue.length) {
      const id = queue.shift()!;
      void run(() => fetchPicture(id, 160).then(() => askColours(id)));
    }
  }
  const now = (id: string) => void run(() => Promise.all([fetchPicture(id, 320), askColours(id)]));

  return {
    now,
    /** The mouse is passing: at once, unless it has just passed many others */
    soon(id: string) {
      if (busy < MOST) return now(id);
      const waitingAt = queue.indexOf(id);
      if (waitingAt >= 0) queue.splice(waitingAt, 1);
      queue.unshift(id);
    },
    later(ids: string[]) {
      queue.push(...ids);
      next();
    },
    stop() {
      queue.length = 0;
    },
  };
}
