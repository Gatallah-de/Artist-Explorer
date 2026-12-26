"use client";
// The colour that spreads over the page behind its text when the background changes.
// `spread` is used by leave.ts and arrive.ts, `recolour` by Paint.
import { pageInk } from "../colours";
import { boxOf, centreOf, isInSight, wantsLessMotion, type Box } from "./screen";
import { running, state } from "./trip";

const SPREAD = 200; // ms. The colour is ahead of the cover, because the new text may have to wait for it
const SPREAD_BACK = 120;
const SPREAD_CURVE = [0.2, 0.6, 0.3, 1] as const;
const FADE = 140;
const FRAME = 16;

/** How many ms a part of the page waits. */
export type Wait = (part: HTMLElement) => number;

export type Wash = {
  /** How many ms from now until it has reached a part of the page */
  reaches: Wait;
  /** Lets it run to its end and then takes it away */
  finish: () => void;
  end: () => void;
};

/** A circle of the new colour grows from the cover. In reverse, the old one shrinks into it. */
export function spread(old: string, next: string, from: Box | undefined, reverse: boolean): Wash {
  if (!from) return fade(old);
  const { x, y } = centreOf(from);
  const toFarthestCorner = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const largest = toFarthestCorner + 8;
  const smallest = Math.min(from.width, from.height) * 0.45;

  const layer = addLayer(reverse ? next : old);
  const size = 512; // drawn small and scaled up, which is cheap and gives a soft edge
  const circle = document.createElement("i");
  circle.style.left = `${x - size / 2}px`;
  circle.style.top = `${y - size / 2}px`;
  circle.style.width = `${size}px`;
  circle.style.height = `${size}px`;
  circle.style.background = reverse ? old : next;
  layer.append(circle);

  const small = `scale(${smallest / (size / 2)})`;
  const full = `scale(${largest / (size / 2)})`;
  const duration = reverse ? SPREAD_BACK : SPREAD;
  const growth = circle.animate(
    { transform: reverse ? [full, small] : [small, full] },
    { duration, easing: `cubic-bezier(${SPREAD_CURVE})`, fill: "both" },
  );

  const edge = 14; // scaled up, the edge is a little soft
  return asWash(growth, layer, (part) => {
    const texts = textIn(part);
    if (!texts.length) return 0;
    const way = reverse
      ? largest - Math.min(...texts.map((box) => distanceTo(box, x, y)))
      : reachOf(part, texts, x, y) - smallest;
    const progress = Math.min(1, (way + edge) / (largest - smallest));
    return duration * timeAt(progress, SPREAD_CURVE);
  });
}

function fade(old: string): Wash {
  const layer = addLayer(old);
  const animation = layer.animate({ opacity: [1, 0] }, { duration: FADE, easing: "ease-out", fill: "both" });
  return asWash(animation, layer, () => FADE);
}

function addLayer(background: string) {
  const layer = document.createElement("div");
  layer.className = "wash";
  layer.style.background = background;
  document.body.append(layer);
  return layer;
}

/** `needs` says how long the animation takes from its start to reach a part. */
function asWash(animation: Animation, layer: HTMLElement, needs: Wait): Wash {
  const end = () => {
    animation.onfinish = null;
    animation.cancel();
    layer.remove();
  };
  return {
    end,
    reaches(part) {
      const needed = needs(part);
      // Counted by the clock, because it also runs on while the browser is busy. Text takes a frame to show up.
      const passed = animation.startTime === null ? 0 : performance.now() - Number(animation.startTime);
      return Math.max(0, needed - passed - FRAME);
    },
    finish() {
      if (animation.playState === "finished") return end();
      animation.onfinish = end;
      running.push(end);
    },
  };
}

/** The page has a new background. Between pages it spreads from the cover, otherwise it fades and the text changes with it. */
export function recolour(background: string) {
  const old = state.background;
  if (old === background) return;
  state.background = background;
  if (!old || state.trip || wantsLessMotion()) return;
  fade(old).finish();
  // The fade starts fast: it is halfway after a third of its time, and that is when the text takes its new colour
  const oldInk = pageInk(old);
  if (oldInk === pageInk(background)) return;
  document.documentElement.animate({ "--ink": [oldInk, oldInk] } as PropertyIndexedKeyframes, FADE / 3);
}

/* ---------- When the circle reaches the text ---------- */

/** Where the text of a part is, as far as it is in sight. */
function textIn(part: HTMLElement) {
  const texts = part.querySelectorAll("h1, h2, p, b, small, button, nav a, .brand");
  return [...texts].map(boxOf).filter(isInSight);
}

/** From a point to the closest edge of a box. 0 if it is inside. */
function distanceTo({ left, top, width, height }: Box, x: number, y: number) {
  const across = Math.max(left - x, 0, x - left - width);
  const down = Math.max(top - y, 0, y - top - height);
  return Math.hypot(across, down);
}

/** How large the circle has to be to cover all text of a part. */
function reachOf(part: HTMLElement, texts: Box[], x: number, y: number) {
  const across = Math.max(...texts.map(({ left, width }) => Math.max(x - left, left + width - x)));
  const up = Math.max(...texts.map(({ top }) => y - top));
  const down = Math.max(...texts.map(({ top, height }) => top + height - y));
  // Down to the end of the screen, because more text may still arrive below
  const toEnd = part.id === "main" ? innerHeight - y : 0;
  return Math.hypot(across, Math.max(up, toEnd, down));
}

/** When a cubic-bezier curve has come this far, as a share of its time. */
function timeAt(progress: number, [x1, y1, x2, y2]: readonly [number, number, number, number]) {
  const curve = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  for (let t = 0; t < 1; t += 0.01) {
    if (curve(t, y1, y2) >= progress) return curve(t, x1, x2);
  }
  return 1;
}
