"use client";
// The first half of the movement between two pages: someone clicked, the next page isn't there yet.
// The clicked cover is lifted off the page, the new colour starts to spread and the old text steps back.
// `leave` is called by every link and by the search, `leaveBack` by Motion. The second half is in arrive.ts.
import { bandsOf, themeOf } from "../colours";
import { coloursOfCover } from "../cover-colours";
import { drawCover, pictureOf, readColours } from "../pictures";
import { addressNow, bigCover, boxOf, isInSight, mainPart, pageParts, wantsLessMotion, type Box } from "./screen";
import { giveUpLater, leftThrough, running, state, stopAll, type Lifted } from "./trip";
import { spread } from "./wash";

const isLoaded = (el: Element): el is HTMLImageElement =>
  el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0;

/** A copy of a cover to fly with. Drawn from the picture that is already loaded, so it is there from the first frame. */
function lift(el: HTMLElement): Lifted {
  const box = boxOf(el);
  const id = el.dataset.cover ?? "";
  const copy = copyOf(el, id, box);
  copy.className = `cover fly ${el.classList.contains("sleeve") ? "sleeve" : ""}`;
  copy.removeAttribute("data-cover");
  copy.setAttribute("aria-hidden", "true");
  return { id, box, copy };
}

function copyOf(el: HTMLElement, id: string, box: Box): HTMLElement {
  const isPicture = el instanceof HTMLImageElement || el instanceof HTMLCanvasElement;
  if (!isPicture) return el.cloneNode(true) as HTMLElement; // a sleeve with the title on it
  const canvas = document.createElement("canvas");
  const loaded = el instanceof HTMLCanvasElement || isLoaded(el) ? el : pictureOf(id)?.img;
  if (loaded) drawCover(canvas, loaded, Math.max(box.width, 320));
  else canvas.style.background = bandsOf(coloursOfCover(id)) ?? el.style.backgroundColor;
  return canvas;
}

/** Puts a copy on the page, in document coordinates so that it scrolls along. */
export function place(copy: HTMLElement, box: Box) {
  copy.style.left = `${box.left + scrollX}px`;
  copy.style.top = `${box.top + scrollY}px`;
  copy.style.width = `${box.width}px`;
  copy.style.height = `${box.height}px`;
  document.body.append(copy);
}

/** The cover that belongs to a click. A button like "Open album" has none inside, but the one beside it shows the same album. */
function coverFor(el: Element | null | undefined, href: string | undefined) {
  const inside = el?.querySelector<HTMLElement>("[data-cover]");
  if (inside) return inside;
  const beside = bigCover();
  return beside && href?.includes(beside.dataset.cover!) ? beside : undefined;
}

/** Called on a click that leads to another page. `el` holds the cover, if there is one. */
export function leave(el?: Element | null, href?: string) {
  if (href && new URL(href, location.href).pathname === location.pathname) return;
  state.goingBack = false;
  delete document.documentElement.dataset.back;
  const cover = coverFor(el, href);
  if (cover && isLoaded(cover)) readColours(cover.dataset.cover!, cover);
  if (wantsLessMotion()) return;
  stopAll();

  const oldBackground = state.background;
  const lifted = cover && isInSight(boxOf(cover)) ? lift(cover) : undefined;
  if (lifted) {
    leftThrough.set(addressNow(), { id: lifted.id, box: lifted.box, background: oldBackground });
    place(lifted.copy, lifted.box);
  }
  state.trip = { back: false, background: oldBackground, cover: lifted, seen: new Map() };

  // If we know the colour of the next page, it starts to spread right now
  const palette = lifted && href?.includes(`/album/${lifted.id}`) ? coloursOfCover(lifted.id) : undefined;
  const background = palette?.length ? themeOf(palette).bg : oldBackground;
  if (lifted && oldBackground && background !== oldBackground) {
    state.early = { background, wash: spread(oldBackground, background, lifted.box, false) };
  }

  // The old text steps back at once, so the click is felt even if the next page takes a moment
  const fading = state.early ? pageParts() : [mainPart()];
  const fades = fading.map((part) =>
    part?.animate({ opacity: [1, 0.15] }, { duration: 120, fill: "forwards", easing: "ease-out" }),
  );
  running.push(() => {
    fades.forEach((fade) => fade?.cancel());
    lifted?.copy.remove();
  });
  giveUpLater();
}

/** The browser's back and forward buttons. The old page is still there at this moment. */
export function leaveBack() {
  state.goingBack = true;
  document.documentElement.dataset.back = "";
  if (wantsLessMotion()) return;
  stopAll();

  const seen = new Map<string, Lifted>();
  for (const el of document.querySelectorAll<HTMLElement>("#main [data-cover]")) {
    if (!isInSight(boxOf(el))) continue;
    const lifted = lift(el);
    // The big one counts if a cover is there twice
    const other = seen.get(lifted.id);
    if (!other || lifted.box.width > other.box.width) seen.set(lifted.id, lifted);
  }
  const oldBackground = state.background;
  const big = bigCover();
  const cover = big && seen.get(big.dataset.cover!);
  state.trip = { back: true, background: oldBackground, cover, seen };

  // The colour we are going back to is known, so it can start right now
  const before = leftThrough.get(addressNow());
  if (before && cover?.id === before.id && before.background !== oldBackground) {
    const { background, box } = before;
    state.early = { background, wash: spread(oldBackground, background, box, true) };
  }
  giveUpLater();
}
