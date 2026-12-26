// Counts with colours the way eyes see them (OKLCH).
// Used by Search by colour, in the browser and on the server.

/** Colours by lightness (0 to 1), strength and hue (0 to 360). Equal steps look about equally large. */
export type Oklch = { l: number; c: number; h: number };
type Three = [number, number, number];

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const encoded = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export function toOklch(hex: string): Oklch {
  const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255)) as Three;
  const x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const p = 1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z;
  const q = 0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z;
  return {
    l: 0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z,
    c: Math.hypot(p, q),
    h: ((Math.atan2(q, p) * 180) / Math.PI + 360) % 360,
  };
}

function toLinear({ l, c, h }: Oklch): Three {
  const [p, q] = [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
  const x = (l + 0.3963377774 * p + 0.2158037573 * q) ** 3;
  const y = (l - 0.1055613458 * p - 0.0638541728 * q) ** 3;
  const z = (l - 0.0894841775 * p - 1.291485548 * q) ** 3;
  return [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ];
}

export const toRgb = (colour: Oklch) =>
  toLinear(colour).map((v) => Math.round(encoded(Math.min(1, Math.max(0, v))) * 255)) as Three;
export const toHex = (colour: Oklch) =>
  `#${toRgb(colour)
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;

/** The strongest colour a screen can show with this lightness and hue. */
export function strongest(l: number, h: number) {
  let [low, high] = [0, 0.33];
  const over = 0.025 * l ** 3; // some blues reach a little over the edge on the way to the strongest one
  for (let i = 0; i < 12; i++) {
    const c = (low + high) / 2;
    if (toLinear({ l, c, h }).every((v) => v >= -over && v <= 1 + over)) low = c;
    else high = c;
  }
  return low;
}

/** How different two colours look. The hue counts less the greyer they are. */
export function distance(a: Oklch, b: Oklch) {
  const hue = 2 * Math.sqrt(a.c * b.c) * Math.sin(((a.h - b.h) * Math.PI) / 360);
  return Math.hypot(a.l - b.l, a.c - b.c, hue);
}

/** "653650" or "#653650" from an address, as #653650. */
export const hexFrom = (text: unknown) =>
  typeof text === "string" && /^#?[0-9a-f]{6}$/i.test(text) ? `#${text.slice(-6).toLowerCase()}` : undefined;

/** Almost the same colours get the same answer, so far fewer of them have to be worked out. Nobody sees the difference. */
export const roughly = (hex: string) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) / 8) * 8)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
