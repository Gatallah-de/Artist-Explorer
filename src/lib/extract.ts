// Reads the main colours from the file of a picture.
// Used by server/colours.ts and scripts/build-colours.mjs.
import sharp from "sharp";
import type { Palette } from "./colours";
import { extract as fromPixels, SIDE } from "./palette.ts";

/** The main colours of a picture file. */
export async function extract(image: Buffer): Promise<Palette> {
  const data = await sharp(image).resize(SIDE, SIDE, { fit: "fill" }).removeAlpha().toColourspace("srgb").raw().toBuffer();
  const pixels: number[][] = [];
  for (let i = 0; i + 2 < data.length; i += 3) pixels.push([data[i]!, data[i + 1]!, data[i + 2]!]);
  return fromPixels(pixels);
}
