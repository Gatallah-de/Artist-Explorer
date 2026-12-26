// Two well-known names for "Surprise me".
// Asked by Connect.
import { NextResponse } from "next/server";
import { surprise } from "@/server/connections";

export const dynamic = "force-dynamic";

/** Two well-known names that are connected. */
export function GET() {
  return NextResponse.json(surprise(), { headers: { "Cache-Control": "no-store" } });
}
