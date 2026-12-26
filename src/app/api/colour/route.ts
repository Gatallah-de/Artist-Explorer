// Finds the records closest to a colour.
// Asked by ColourSearch.
import { NextRequest, NextResponse } from "next/server";
import { hexFrom } from "@/lib/oklch";
import { closest } from "@/server/shelves";

/** ?c=653650: the records whose covers have the most of this colour. */
export function GET(req: NextRequest) {
  const hex = hexFrom(req.nextUrl.searchParams.get("c"));
  if (!hex) return NextResponse.json({ error: "no colour" }, { status: 400 });
  return NextResponse.json(closest(hex), { headers: { "Cache-Control": "public, max-age=86400, s-maxage=2592000" } });
}
