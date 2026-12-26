// A random record for other programs, such as a Discord bot. Described in the README.
// Asked by other programs only.
import { NextRequest, NextResponse } from "next/server";
import { answerOf, anyRecord } from "@/server/days";
import { tooMany } from "@/server/limit";

export const dynamic = "force-dynamic";

/** Any record from the list of the days, for other programs. Its small cover is always stored, so it comes quickly. */
export function GET(req: NextRequest) {
  return tooMany(req) ?? NextResponse.json(answerOf(anyRecord(), 320), { headers: { "Cache-Control": "public, max-age=0, s-maxage=5" } });
}
