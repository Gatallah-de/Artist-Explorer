// The record of the day for other programs, such as a Discord bot. Described in the README.
// Asked by other programs only.
import { NextRequest, NextResponse } from "next/server";
import { berlinDate, secondsLeft } from "@/lib/days";
import { answerOf, recordOfTheDay } from "@/server/days";
import { tooMany } from "@/server/limit";

/** The record of the day, for other programs. Changes at midnight in Berlin. */
export function GET(req: NextRequest) {
  const now = Date.now();
  const date = berlinDate(now);
  // An hour at most, because of the nights when the clocks change
  const left = Math.min(3600, secondsLeft(now));
  return tooMany(req) ?? NextResponse.json({ date, ...answerOf(recordOfTheDay(date), 640) }, { headers: { "Cache-Control": `public, max-age=${Math.min(60, left)}, s-maxage=${left}` } });
}
