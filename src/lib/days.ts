// Which record belongs to which day, by Berlin time.
// Used by server/days.ts, HomeRecords and the address for other programs.

/** A record and, if there is something to tell, a line about someone who plays or sings on it. The name stands in [ ]. */
export type DayRow = [id: string, title: string, artist: string, year: number, line?: string, person?: string];
export type Days = { start: string; albums: DayRow[]; christmas: DayRow[] };

const DAY = 24 * 60 * 60;
const berlin = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "medium" });

/** The date in Berlin, like 2026-12-26 */
export const berlinDate = (now = Date.now()) => berlin.format(now).slice(0, 10);

/** Until midnight in Berlin. In the two nights when the clocks change it is an hour off before 3 o'clock. */
export function secondsLeft(now = Date.now()) {
  const [h, m, s] = berlin.format(now).slice(11).split(":").map(Number);
  return DAY - (h! * 3600 + m! * 60 + s!);
}

/** The record of a day: the next one in the list, and a Christmas record on Christmas Eve. */
export function recordOf({ start, albums, christmas }: Days, date: string): DayRow {
  if (date.endsWith("-12-24")) return christmas[Number(date.slice(0, 4)) % christmas.length]!;
  const day = (Date.parse(date) - Date.parse(start)) / (DAY * 1000);
  return albums[((day % albums.length) + albums.length) % albums.length]!;
}

/** The parts of a line: before the name, the name, after it. */
export function partsOf(line: string) {
  const [, before, name, after] = /^(.*)\[(.+?)\](.*)$/.exec(line)!;
  return { before: before!, name: name!, after: after! };
}
