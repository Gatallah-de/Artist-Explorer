// Draws the favourites as a picture to download.
// Used by the page Favourites.
import { bandsOrder, DARK, DAY, NIGHT, visibleOn, type Palette, type Palettes } from "./colours";
import type { Favorite } from "./favorites";

const [WIDTH, HEIGHT, EDGE] = [1200, 1500, 60];

/** The favourites as a picture: a stripe for each in the colours of its cover, the titles and "Back Cover". No covers. */
export async function drawPoster(items: Favorite[], colours: Palettes): Promise<Blob | null> {
  const theme = matchMedia(DARK).matches ? NIGHT : DAY;
  const family = getComputedStyle(document.body).fontFamily;
  // Settled is enough: this also fails where only the fallback is missing, which needs Arial
  await Promise.allSettled([700, 800].map((weight) => document.fonts.load(`${weight} 40px ${family}`)));
  const canvas = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
  // The titles take as much room as they need, the stripes the rest
  const columns = items.length > 20 ? 3 : items.length > 8 ? 2 : 1;
  const rows = Math.ceil(items.length / columns);
  const step = 64 - 5 * columns;
  const high = HEIGHT - rows * step - 210;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  items.forEach((item, i) => {
    const left = Math.round((i * WIDTH) / items.length);
    const width = Math.round(((i + 1) * WIDTH) / items.length) - left;
    const palette = colours[item.cover ?? ""];
    const bands: Palette = palette?.length ? bandsOrder(palette) : [[theme.two, 100]];
    const all = bands.reduce((sum, [, share]) => sum + share, 0);
    let y = 0;
    for (const [hex, share] of bands) {
      ctx.fillStyle = visibleOn(theme.bg, hex);
      ctx.fillRect(left, Math.floor(y), width, Math.ceil((share / all) * high) + 1);
      y += (share / all) * high;
    }
  });
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, high, WIDTH, HEIGHT - high); // the lowest bands reach a little too far

  // The titles, in the order of the stripes: down the first column, then the next one
  ctx.fillStyle = theme.ink;
  ctx.textBaseline = "alphabetic";
  const column = (WIDTH - 2 * EDGE + 30) / columns;
  ctx.font = `700 ${40 - columns * 4}px ${family}`;
  items.forEach(({ title }, i) => {
    ctx.fillText(fit(ctx, title, column - 30), EDGE + Math.floor(i / rows) * column, high + 76 + (i % rows) * step);
  });
  ctx.font = `800 44px ${family}`;
  ctx.fillText("Back Cover", EDGE, HEIGHT - EDGE);
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}

function fit(ctx: CanvasRenderingContext2D, title: string, width: number) {
  if (ctx.measureText(title).width <= width) return title;
  const letters = [...title];
  while (letters.length && ctx.measureText(`${letters.join("").trimEnd()}…`).width > width) letters.pop();
  return `${letters.join("").trimEnd()}…`;
}
