import sharp from "sharp";
import type { Palette } from "./colours";

/** The six main colours of a picture (k-means on a 48 × 48 copy). Same picture, same result. */
export async function extract(image: Buffer): Promise<Palette> {
  const data = await sharp(image).resize(48, 48, { fit: "fill" }).removeAlpha().toColourspace("srgb").raw().toBuffer();
  const pixels: number[][] = [];
  for (let i = 0; i + 2 < data.length; i += 3) pixels.push([data[i]!, data[i + 1]!, data[i + 2]!]);
  const distance = (a: number[], b: number[]) => (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2;

  let centres = [0, 1, 2, 3, 4, 5].map((k) => pixels[Math.floor(((k + 0.5) * pixels.length) / 6)]!);
  let counts: number[] = [];
  for (let round = 0; round < 14; round++) {
    const sums = centres.map(() => [0, 0, 0]);
    counts = centres.map(() => 0);
    for (const p of pixels) {
      let near = 0;
      for (let i = 1; i < centres.length; i++) if (distance(p, centres[i]!) < distance(p, centres[near]!)) near = i;
      counts[near]!++;
      for (let k = 0; k < 3; k++) sums[near]![k]! += p[k]!;
    }
    centres = centres.map((c, i) => (counts[i] ? sums[i]!.map((v) => v / counts[i]!) : c));
  }
  return centres
    .map((c, i): Palette[number] => ["#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""), Math.round((counts[i]! / pixels.length) * 100)])
    .filter(([, share]) => share > 1)
    .sort((a, b) => b[1] - a[1]);
}
