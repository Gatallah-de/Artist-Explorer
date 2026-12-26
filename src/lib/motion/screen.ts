// Small helpers that measure what is on the screen.
// Used by the other files in this folder only.
export type Box = { left: number; top: number; width: number; height: number };

/** The device asks for less movement. */
export const wantsLessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const addressNow = () => location.pathname + location.search;
export const mainPart = () => document.getElementById("main");
export const pageParts = () => [...document.querySelectorAll<HTMLElement>("#main, .top, footer")];

export function boxOf(el: Element): Box {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
}

export function isInSight({ left, top, width, height }: Box) {
  const inHeight = top < innerHeight && top + height > 0;
  const inWidth = left < innerWidth && left + width > 0;
  return width > 0 && inHeight && inWidth;
}

export const centreOf = ({ left, top, width, height }: Box) => ({ x: left + width / 2, y: top + height / 2 });

/** The cover the page is about: the large one, or the open stripe on phones. */
export function bigCover() {
  const all = document.querySelectorAll<HTMLElement>("#main .big [data-cover], #main .stripes [data-on] [data-cover]");
  return [...all].find((el) => isInSight(boxOf(el)));
}
