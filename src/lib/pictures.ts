"use client";
// The covers the browser has already loaded, so they can be shown again at once.
// Also reads the colours of a cover from its picture, if they aren't known yet.
// Used by Cover, Stripes and Surprise, and by the movement between pages (lib/motion).
import type { Palette } from "./colours";
import { coloursOfCover, keepPalettes } from "./cover-colours";
import { extract, SIDE } from "./palette";

type Picture = { src: string; width: number; img: HTMLImageElement };
const pictures = new Map<string, Picture>(); // cover: the sharpest picture the browser has loaded

export const widthOf = (src: string) => Number(/(\d+)\.webp/.exec(src)?.[1] ?? 0);
export const pictureOf = (id: string) => pictures.get(id);

export function keepPicture(id: string, src: string, loaded?: HTMLImageElement) {
  const width = widthOf(src);
  const widthSoFar = pictures.get(id)?.width ?? 0;
  if (widthSoFar >= width) return;
  // Holding on to the element keeps the picture in memory, so it can be shown at once
  if (loaded) {
    pictures.set(id, { src, width, img: loaded });
    if (wanted.has(id)) readColours(id, loaded);
    return;
  }
  const img = new Image();
  img.src = src;
  void img.decode().then(() => keepPicture(id, src, img), () => undefined);
}

const loading = new Map<string, Promise<void>>();

/** Loads a cover before it is needed. Resolves in any case, also when there is none. */
export function fetchPicture(id: string, width: 160 | 320): Promise<void> {
  if (pictures.has(id)) return Promise.resolve();
  const src = `/cover/${id}/${width}.webp`;
  const current = loading.get(src);
  if (current) return current;
  const img = new Image();
  if (width === 160) img.fetchPriority = "low"; // only a precaution, so everything else goes first
  img.src = src;
  const next = img
    .decode()
    .then(() => keepPicture(id, img.src, img), () => undefined)
    .finally(() => loading.delete(src));
  loading.set(src, next);
  return next;
}

/** Draws a loaded picture at once, cut to a square like the covers on the page. */
export function drawCover(canvas: HTMLCanvasElement, from: HTMLImageElement | HTMLCanvasElement, width: number) {
  const isImage = from instanceof HTMLImageElement;
  const fromWidth = isImage ? from.naturalWidth : from.width;
  const fromHeight = isImage ? from.naturalHeight : from.height;
  const shortSide = Math.min(fromWidth, fromHeight);
  if (!shortSide) return;
  const side = Math.min(640, Math.max(1, Math.round(width * devicePixelRatio)));
  canvas.width = side;
  canvas.height = side;
  // No source rectangle: with srcset, a picture's own size isn't the size of its file
  const drawnWidth = (side * fromWidth) / shortSide;
  const drawnHeight = (side * fromHeight) / shortSide;
  canvas.getContext("2d")!.drawImage(from, (side - drawnWidth) / 2, (side - drawnHeight) / 2, drawnWidth, drawnHeight);
}

/* ---------- Colours from a picture ---------- */

const wanted = new Set<string>(); // covers whose colours are read from the picture if that is there first

/** From now on the colours of these covers may also come from their pictures. */
export function wantColours(ids: string[]) {
  for (const id of ids) {
    wanted.add(id);
    const picture = pictures.get(id);
    if (picture) readColours(id, picture.img);
  }
}

export function readColours(id: string, img: HTMLImageElement) {
  if (!coloursOfCover(id)) keepPalettes({ [id]: readPalette(img) });
}

/** Reads the colours straight from a loaded picture, the same way the server does. */
function readPalette(img: HTMLImageElement): Palette | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = SIDE;
    canvas.height = SIDE;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.imageSmoothingQuality = "high";
    context.drawImage(img, 0, 0, SIDE, SIDE);
    const { data } = context.getImageData(0, 0, SIDE, SIDE);
    // Four numbers for each pixel: red, green, blue and how solid it is
    const pixels: number[][] = [];
    for (let i = 0; i < data.length; i += 4) pixels.push([data[i]!, data[i + 1]!, data[i + 2]!]);
    return extract(pixels);
  } catch {
    return null;
  }
}
