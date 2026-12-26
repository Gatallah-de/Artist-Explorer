// The most played records of every year in one file.
// Loaded by Years, so the slider answers at once.
import { recordsOf, YEARS } from "@/server/shelves";

export const dynamic = "force-static";

/** All years at once, so that the records can follow while someone drags. */
export function GET() {
  return Response.json(Object.fromEntries(YEARS.map((year) => [year, recordsOf(year)])), { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } });
}
