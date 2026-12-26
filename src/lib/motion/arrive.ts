"use client";
// The second half of the movement between two pages: the next page is there.
// The lifted cover glides to its place, and each part of the text shows as soon as its background can carry it.
// Going back runs the same thing in reverse. Called by Motion; the first half is in leave.ts.
// Only transform and opacity are animated, so the browser can do it without layout work.
import { contrast, pageInk } from "../colours";
import { place } from "./leave";
import { addressNow, bigCover, boxOf, centreOf, isInSight, pageParts, type Box } from "./screen";
import { leftThrough, PATIENCE, running, state, stopAll, type EarlyWash, type Lifted, type Trip } from "./trip";
import { spread, type Wait } from "./wash";

const GLIDE = 450; // ms
const EASE = "cubic-bezier(.5, 0, .15, 1)"; // soft start, softer landing
const TEXT = 60; // ms the text takes to show

/** Called when the next page is in the document, before it is painted. */
export function arrive() {
  const { trip, early } = state;
  if (!trip) return;
  state.trip = undefined;
  state.early = undefined; // so that stopAll lets it run on
  stopAll();
  // The new text waits, invisible, until it can be read
  const showText = holdText(pageParts());
  // The browser needs a moment to scroll back to where people were
  if (trip.back) requestAnimationFrame(() => showText(move(trip, early)));
  else showText(move(trip, early));
}

/** Hides text and returns what shows it again, each part after so many milliseconds. */
function holdText(parts: HTMLElement[]) {
  const fades = parts.map((part) =>
    part.animate({ opacity: [0, 1] }, { duration: TEXT, fill: "backwards", easing: "ease-out" }),
  );
  fades.forEach((fade) => fade.pause());
  running.push(() => fades.forEach((fade) => fade.cancel()));
  return (wait: Wait) => {
    // Measure all of them first, then start all of them
    const delays = parts.map(wait);
    fades.forEach((fade, i) => {
      fade.effect!.updateTiming({ delay: delays[i]! });
      fade.play();
    });
  };
}

/** Starts the movement. Returns how long each part of the page waits for its background. */
function move(trip: Trip, early: EarlyWash | undefined): Wait {
  const { cover, target, reverse } = findWay(trip);
  const start = cover?.box;
  const end = target && boxOf(target);
  const wait = colourPage(trip, early, reverse ? end : start, reverse);
  if (cover && target && end) glide(cover, target, end);
  return wait;
}

type Way = { cover: Lifted | undefined; target: HTMLElement | undefined; reverse: boolean };

/** Which cover flies, and where to. */
function findWay(trip: Trip): Way {
  const { cover } = trip;
  if (!trip.back) {
    const big = bigCover();
    const isSame = cover && big?.dataset.cover === cover.id;
    return { cover, target: isSame ? big : undefined, reverse: false };
  }
  const target = cover && placeOf(cover.id);
  if (target) return { cover, target, reverse: true };
  // The forward button: the next page is about a cover that was in sight here
  const big = bigCover();
  const seen = big && trip.seen.get(big.dataset.cover!);
  return { cover: seen, target: seen && big, reverse: false };
}

/** Where a cover belongs when going back: closest to where it was clicked. */
function placeOf(id: string) {
  const all = document.querySelectorAll<HTMLElement>(`#main [data-cover="${CSS.escape(id)}"]`);
  const inSight = [...all].filter((el) => isInSight(boxOf(el)));
  const before = leftThrough.get(addressNow());
  if (!before) return inSight[0];
  const was = centreOf(before.box);
  const distance = (el: HTMLElement) => {
    const box = boxOf(el);
    const { x, y } = centreOf(box);
    return Math.hypot(x - was.x, y - was.y) + Math.abs(box.width - before.box.width);
  };
  return inSight.sort((a, b) => distance(a) - distance(b))[0];
}

const isReadable = (next: string, old: string) => contrast(pageInk(next), old) >= 4.5;

/** Brings the new background, unless it is on its way since the click. */
function colourPage(trip: Trip, early: EarlyWash | undefined, from: Box | undefined, reverse: boolean): Wait {
  let old = trip.background;
  let wash = early?.wash;
  if (early && early.background !== state.background) {
    early.wash.end(); // rare: the page has another colour than its cover led us to expect
    wash = undefined;
    old = early.background;
  }
  if (!wash && old && old !== state.background) wash = spread(old, state.background, from, reverse);
  wash?.finish();
  return (part) => (!wash || isReadable(state.background, old) ? 0 : wash.reaches(part));
}

/** Moves the copy to the place of the real cover, which stays hidden until then. */
function glide({ box: start, copy, id }: Lifted, target: HTMLElement, end: Box) {
  place(copy, end);
  // A style rule instead of the element itself: React may replace it while the page still loads
  const selector = `#main ${groupOf(target)} [data-cover="${id}"]`;
  const hide = document.createElement("style");
  hide.textContent = `${selector}{opacity:0}`;
  document.head.append(hide);

  const x = start.left - end.left;
  const y = start.top - end.top;
  const scale = `scale(${start.width / end.width}, ${start.height / end.height})`;
  const flight = copy.animate(
    { transform: [`translate(${x}px, ${y}px) ${scale}`, "none"] },
    { duration: GLIDE, easing: EASE },
  );

  let gone = false;
  const cleanUp = () => {
    gone = true;
    hide.remove();
    copy.remove();
  };
  flight.onfinish = async () => {
    // The copy stays on top until the cover below it is really drawn
    await untilDrawn(selector, () => gone);
    if (gone) return;
    hide.remove();
    requestAnimationFrame(() => requestAnimationFrame(cleanUp));
  };
  running.push(() => {
    flight.onfinish = null;
    flight.cancel();
    cleanUp();
  });
}

/** The part of the page a cover is in. */
function groupOf(cover: HTMLElement) {
  if (cover.closest(".big")) return ".big";
  if (cover.closest(".stripes")) return ".stripes [data-on]";
  return ".covers";
}

async function untilDrawn(selector: string, isGone: () => boolean) {
  const until = performance.now() + PATIENCE;
  while (!isGone() && performance.now() < until) {
    const el = document.querySelector(selector);
    if (el && !(el instanceof HTMLImageElement)) return;
    if (el instanceof HTMLImageElement && el.complete && el.naturalWidth) {
      const isDecoded = await el.decode().then(() => true, () => false);
      if (isDecoded) return;
    }
    await new Promise(requestAnimationFrame);
  }
}
