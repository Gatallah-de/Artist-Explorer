// Sends the main colours of covers.
// Asked by lib/cover-colours.ts and by the page Favourites.
import { NextRequest, NextResponse } from "next/server";
import { isMbid } from "@/lib/ids";
import { coloursOf } from "@/server/colours";

export const maxDuration = 30;

/** ?ids=a,b: cover colours for the favourites, which only the browser knows. */
export async function GET(req: NextRequest) {
  const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").filter(isMbid).slice(0, 60);
  const colours = await coloursOf(ids);
  const complete = ids.every((id) => id in colours);
  return NextResponse.json(colours, { headers: { "Cache-Control": complete ? "public, max-age=86400, s-maxage=2592000" : "no-store" } });
}
