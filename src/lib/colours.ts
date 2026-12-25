/** Colours of a cover: [hex, share of the picture in percent], most common first. */
export type Palette = [hex: string, share: number][];
export type Palettes = Record<string, Palette | null>;
export type Theme = { bg: string; ink: string; hi: string; two: string };

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export function luminance(hex: string) {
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
const mix = (a: string, b: string, t: number) =>
  "#" + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i]! - v) * t).toString(16).padStart(2, "0")).join("");

export const PLAIN: Theme = { bg: "#d5dadb", ink: "#000000", hi: "#000000", two: "#c3cacc" };

/** The colours of a cover as stripes, dark ones on top. Seen in its place until the cover is there. */
export function bandsOf(palette?: Palette | null) {
  if (!palette?.length) return undefined;
  const all = palette.reduce((sum, [, share]) => sum + share, 0);
  let at = 0;
  const stops = [...palette].sort((a, b) => luminance(a[0]) - luminance(b[0])).map(([hex, share]) => {
    const from = at;
    at += (share / all) * 100;
    return `${hex} ${from.toFixed(1)}% ${at.toFixed(1)}%`;
  });
  return `linear-gradient(${stops.join(",")})`;
}

/** Background, text, button and second background for a page. */
export function themeOf(palette?: Palette | null): Theme {
  if (!palette?.length) return PLAIN;
  const weight = ([hex, share]: Palette[number]) => share * (0.35 + vivid(hex) / 160);
  const bg = [...palette].sort((a, b) => weight(b) - weight(a))[0]![0];
  const ink = inkOn(bg);
  const rest = palette.filter(([hex]) => hex !== bg);
  const hi = rest.filter(([hex]) => contrast(hex, bg) >= 1.9).sort((a, b) => vivid(b[0]) - vivid(a[0]))[0]?.[0] ?? ink;
  const two = rest.filter(([hex]) => hex !== hi).sort((a, b) => b[1] - a[1])[0]?.[0] ?? mix(bg, ink, 0.12);
  return { bg, ink, hi, two };
}

export function themeCss(palette?: Palette | null) {
  const t = themeOf(palette);
  return `:root{--bg:${t.bg};--ink:${t.ink};--hi:${t.hi};--hi-ink:${inkOn(t.hi)};--two:${t.two};--two-ink:${inkOn(t.two)};--bands:${bandsOf(palette) ?? t.two};color-scheme:${t.ink === "#ffffff" ? "dark" : "light"};--flipped:${t.ink === "#ffffff" ? "light" : "dark"}}`;
}
