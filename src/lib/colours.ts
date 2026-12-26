// Turns the colours of a cover into the colours of a page, with text that can be read on them.
// Used by nearly everything that draws, on the server and in the browser.

/** Colours of a cover: [hex, share of the picture in percent], most common first. */
export type Palette = [hex: string, share: number][];
export type Palettes = Record<string, Palette | null>;
export type Theme = { bg: string; ink: string; hi: string; two: string };

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** White or black, whichever is readable. One of the two always reaches 4.5:1. */
export const inkOn = (bg: string) => (contrast(bg, "#ffffff") >= 4.5 ? "#ffffff" : "#000000");

const vivid = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex));
/** From colour a (t = 0) to colour b (t = 1). */
function mix(a: string, b: string, t: number) {
  const end = rgb(b);
  const mixed = rgb(a).map((v, i) => Math.round(v + (end[i]! - v) * t));
  return `#${mixed.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** CIELAB: here, the distance between two colours is about how different they look. */
function lab(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const f = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const [x, y, z] = [
    f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505),
    f(0.2126 * r + 0.7152 * g + 0.0722 * b),
    f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089),
  ];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export function difference(a: string, b: string) {
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(...p.map((v, i) => v - q[i]!));
}

export const VISIBLE = 12; // from this difference on, a stripe stands out from the page
/** The colour itself, or if it is almost the one of the page, the closest one that can just be seen there. */
export function visibleOn(bg: string, hex: string) {
  const ink = pageInk(bg);
  let seen = hex;
  for (let t = 0.02; difference(seen, bg) < VISIBLE; t += 0.02) seen = mix(hex, ink, t);
  return seen;
}

/** The site's own colours, for pages without a cover. The device decides which of the two. */
export const DAY: Theme = { bg: "#f1e8d6", ink: "#1c1a2b", hi: "#c8402f", two: "#e5d9c1" };
export const NIGHT: Theme = { bg: "#16151d", ink: "#f1e8d6", hi: "#c8402f", two: "#24222e" };
export const DARK = "(prefers-color-scheme: dark)";

/** The text colour of a page with this background. */
export const pageInk = (bg: string) => [DAY, NIGHT].find((t) => t.bg === bg)?.ink ?? inkOn(bg);

/** Two lines of a barcode for a cover: its main colour, and the one that stands out most from it. */
export function linesOf(palette: Palette, bg: string): [hex: string, width: number][] {
  const weight = ([hex, share]: Palette[number]) => share * (0.35 + vivid(hex) / 100);
  const [first, ...rest] = [...palette].sort((a, b) => weight(b) - weight(a));
  const standsOut = ([hex]: Palette[number]) => vivid(hex) + difference(hex, first![0]);
  const second = rest.sort((a, b) => standsOut(b) - standsOut(a))[0];
  return [first!, ...(second ? [second] : [])].map(([hex, share]) => [
    visibleOn(bg, hex),
    Math.min(4, Math.max(1, Math.round(share / 9))),
  ]);
}

/** From dark to light, the way every stripe is drawn */
export const bandsOrder = (palette: Palette): Palette => [...palette].sort((a, b) => luminance(a[0]) - luminance(b[0]));

/** The colours of a cover as stripes, dark ones on top. Seen in its place until the cover is there. */
export function bandsOf(palette?: Palette | null) {
  if (!palette?.length) return undefined;
  const all = palette.reduce((sum, [, share]) => sum + share, 0);
  let at = 0;
  const stops = bandsOrder(palette).map(([hex, share]) => {
    const from = at;
    at += (share / all) * 100;
    return `${hex} ${from.toFixed(1)}% ${at.toFixed(1)}%`;
  });
  return `linear-gradient(${stops.join(",")})`;
}

/** Background, text, button and second background for a page. */
export function themeOf(palette?: Palette | null): Theme {
  if (!palette?.length) return DAY;
  const weight = ([hex, share]: Palette[number]) => share * (0.35 + vivid(hex) / 160);
  const bg = [...palette].sort((a, b) => weight(b) - weight(a))[0]![0];
  const ink = inkOn(bg);
  const rest = palette.filter(([hex]) => hex !== bg);
  const hi = rest.filter(([hex]) => contrast(hex, bg) >= 1.9).sort((a, b) => vivid(b[0]) - vivid(a[0]))[0]?.[0] ?? ink;
  const two = rest.filter(([hex]) => hex !== hi).sort((a, b) => b[1] - a[1])[0]?.[0] ?? mix(bg, ink, 0.12);
  return { bg, ink, hi, two };
}

export function themeCss(palette?: Palette | null) {
  if (!palette?.length)
    return `${rootCss(DAY, DAY.ink, DAY.two)}@media ${DARK}{${rootCss(NIGHT, NIGHT.ink, NIGHT.two)}}`;
  const t = themeOf(palette);
  return rootCss(t, inkOn(t.two), bandsOf(palette)!);
}

function rootCss(t: Theme, twoInk: string, bands: string) {
  const [scheme, flipped] = luminance(t.bg) < luminance(t.ink) ? ["dark", "light"] : ["light", "dark"];
  return `:root{--bg:${t.bg};--ink:${t.ink};--hi:${t.hi};--hi-ink:${inkOn(t.hi)};--two:${t.two};--two-ink:${twoInk};--bands:${bands};color-scheme:${scheme};--flipped:${flipped}}`;
}
