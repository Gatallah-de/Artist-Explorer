// The record of the day and random records.
// Used by the home page and the two addresses for other programs.
import "server-only";
import data from "@/data/days.json";
import { berlinDate, recordOf, type DayRow, type Days } from "@/lib/days";
import { SITE_URL } from "@/lib/site";
import { tintOf } from "./colours";

const days = data as unknown as Days;

export const recordOfTheDay = (date = berlinDate()) => recordOf(days, date);
export const anyRecord = () => days.albums[Math.floor(Math.random() * days.albums.length)]!;

/** What the two addresses for other programs answer. */
export const answerOf = ([id, title, artist, year, line]: DayRow, width: 320 | 640) => ({
  title,
  artist,
  year,
  colour: tintOf(id),
  cover: `${SITE_URL}/cover/${id}/${width}.webp`,
  page: `${SITE_URL}/album/${id}`,
  line: line?.replace(/[[\]]/g, "") ?? null,
});
