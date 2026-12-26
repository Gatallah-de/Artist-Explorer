// A random album for "Surprise me".
// Asked by the component Surprise.
import { NextRequest, NextResponse } from "next/server";
import { knownAlbum, surprises } from "@/server/known";

/** A random album or EP from the ready-made list. ?not=… is the last one, which won't come again right away. */
export function GET(req: NextRequest) {
  const not = req.nextUrl.searchParams.get("not");
  const ids = surprises.filter((id) => id !== not);
  const id = ids[Math.floor(Math.random() * ids.length)]!;
  return NextResponse.json({ id, ...knownAlbum(id) }, { headers: { "Cache-Control": "no-store" } });
}
