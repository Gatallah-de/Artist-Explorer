import { tmpdir } from "node:os";
import { join } from "node:path";

/** The made-up artists and albums of the tests. */
// The server keeps answers between runs, so every run gets its own IDs and artist. Set in playwright.config.ts.
const RUN = process.env.TEST_RUN ?? "00000000";
/** Requests to services that have no made-up answer. Must stay empty. */
export const UNEXPECTED = join(tmpdir(), `back-cover-${RUN}.log`);
const id = (n) => `${RUN}-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const ARTIST = { id: id(1), name: `The Paper Lanterns ${RUN}` };
export const NEIGHBOUR = { id: id(2), name: "Salt Museum" };
export const WIKIDATA = `Q${parseInt(RUN, 16)}000`;
export const OLD_ARTIST = `PaperLanterns0${RUN}`; // a Spotify ID, as in links from before 2027

export const IDA = id(12);
export const PEOPLE = {
  singer: [id(11), "Ada Winter"], bass: [IDA, "Ida Moss"], producer: [id(13), "Tom Reed"],
  designer: [id(14), "Mia Frost"], lawyer: [id(15), "Harbour Records Ltd."],
};

/** Artists with this many records, for the row of stripes. */
export const ROWS = [2, 3, 10, 40].map((count) => ({ count, by: id(200 + count) }));
/** An artist with one cover that takes long. */
export const LATE = id(300);

const TRACKS = ["Ferry Song", "Lamplight", "Fog", "Last Boat Home"];
/** Oldest first. `plays` runs the other way, so the two orders can't be mixed up. */
export const ALBUMS = [
  { id: id(101), by: ARTIST.id, title: "Night Ferry", date: "1991-03-04", plays: 9000, tracks: TRACKS },
  ...Array.from({ length: 13 }, (_, i) => ({ id: id(102 + i), by: ARTIST.id, title: `Harbour Tapes ${i + 1}`, date: `${1992 + i}-05-01`, plays: 1000 - i * 10, tracks: ["One", "Two", "Three"] })),
  { id: id(120), by: ARTIST.id, title: "Live at the Pier", date: "2006-01-01", plays: 5000, live: true, tracks: ["One"] },
  { id: id(125), by: IDA, title: "Ida Alone", date: "2001-02-03", plays: 300, tracks: ["Attic"] },
  ...ROWS.flatMap(({ by, count }) => Array.from({ length: count }, (_, i) => ({ id: id(count * 1000 + i), by, title: `Row ${count} Record ${i + 1}`, date: `${1950 + i + (i % 3 ? 0 : 1)}-0${1 + (i % 9)}-01`, plays: 10, tracks: ["One"] }))),
  ...Array.from({ length: 4 }, (_, i) => ({ id: id(140 + i), by: LATE, title: `Late ${i + 1}`, date: `${1990 + i}-01-01`, plays: 10, slowCover: i === 1, tracks: ["One"] })),
  { id: id(130), by: NEIGHBOUR.id, title: "Other Rooms", date: "1999-09-09", plays: 700, noCover: true, tracks: ["Hall", "Stairs"] },
];
export const NIGHT_FERRY = ALBUMS[0].id;
export const NO_COVER = ALBUMS.at(-1).id;
export const BUSY = id(999); // for this album, no service answers
export const MISSING = id(404);
