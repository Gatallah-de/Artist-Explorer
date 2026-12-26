// Rows of records from our list: by colour and by year.
// Used by Search by colour and Travel through the years.
import "server-only";
import famous from "@/data/famous.json";
import type { Palettes } from "@/lib/colours";
import { distance, roughly, toOklch, type Oklch } from "@/lib/oklch";
import { knownColours } from "./colours";

/** Records that stand together in a row. */
export type Shelf = { items: { id: string; title: string; sub: string }[]; colours: Palettes };

type Row = [id: string, title: string, artist: string, year: number, listeners: number];
type Album = { row: Row; colours: { colour: Oklch; share: number }[] };

const MOST = 20;
const FIRST_YEAR = 1960;

/** Albums and EPs whose cover we have, best known first. Some are in the list twice. */
const albums: Album[] = [];
const seen = new Set<string>();
for (const row of famous.albums as Row[]) {
  const [id, title, artist, year] = row;
  const palette = knownColours([id])[id];
  const name = `${title} ${artist} ${year}`.toLowerCase();
  if (!palette || seen.has(name)) continue;
  seen.add(name);
  albums.push({ row, colours: palette.map(([hex, share]) => ({ colour: toOklch(hex), share })) });
}

const shelf = (list: Album[]): Shelf => ({
  items: list.map(({ row: [id, title, artist, year] }) => ({ id, title, sub: year ? `${artist}, ${year}` : artist })),
  colours: knownColours(list.map((a) => a.row[0])),
});

const NEAR = 0.09; // at this distance a colour counts about a third
const STEP = 5; // percent of the cover. Within one step two covers fit equally well

/** How much of the cover has this colour, in percent. Colours close to it count in part. */
const shareOf = (wanted: Oklch, { colours }: Album) =>
  colours.reduce((sum, { colour, share }) => sum + share * Math.exp(-((distance(colour, wanted) / NEAR) ** 2)), 0);

function rank(wanted: Oklch) {
  const all = albums.map((album, i) => {
    const share = shareOf(wanted, album);
    return { album, i, share, step: Math.round(share / STEP) };
  });
  // Where no cover has the colour, the closest ones come first
  return all.sort((a, b) => b.step - a.step || (a.step ? 0 : b.share - a.share) || a.i - b.i).map(({ album }) => album);
}

/** The records whose covers have the most of a colour. */
export const closest = (hex: string) => shelf(rank(toOklch(roughly(hex))).slice(0, MOST));

/** One record for each hue, to start with. */
let rainbow: Shelf | undefined;
export function spectrum() {
  if (rainbow) return rainbow;
  const list: Album[] = [];
  for (let i = 0; i < MOST; i++)
    list.push(rank({ l: 0.62, c: 0.15, h: 20 + (i * 360) / MOST }).find((a) => !list.includes(a))!);
  return (rainbow = shelf(list));
}

const byYear = new Map<number, Album[]>();
for (const album of albums) {
  const year = album.row[3];
  if (year >= FIRST_YEAR) byYear.set(year, [...(byYear.get(year) ?? []), album]);
}
export const YEARS = [...byYear.keys()].sort((a, b) => a - b);

/** The most played records of a year. */
export const recordsOf = (year: number) => shelf((byYear.get(year) ?? []).slice(0, MOST));
