// Finds people and bands by name.
// Asked by the two fields in Connect.
import { NextRequest, NextResponse } from "next/server";
import { findPeople } from "@/server/connections";

/** ?q=… finds people and bands in the ready-made list. */
export function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  return NextResponse.json(q.length < 2 ? [] : findPeople(q), { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
