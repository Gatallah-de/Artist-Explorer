// Limits how often someone may ask.
// Used by the two addresses for other programs.
import "server-only";
import { NextRequest, NextResponse } from "next/server";

const MOST = 30;
const MINUTE = 60_000;

let calls = new Map<string, number>();
let since = 0;

/**
 * At most 30 answers a minute for each IP address. Every running copy of the server counts for itself, in memory only.
 * Answers from the CDN's cache don't get here, so they aren't counted.
 */
export function tooMany(req: NextRequest) {
  const now = Date.now();
  if (now - since > MINUTE) [calls, since] = [new Map(), now];
  const ip = req.headers.get("x-real-ip") ?? "";
  const count = (calls.get(ip) ?? 0) + 1;
  calls.set(ip, count);
  if (count <= MOST) return undefined;
  const wait = Math.ceil((since + MINUTE - now) / 1000);
  return NextResponse.json({ error: "too many requests" }, { status: 429, headers: { "Retry-After": String(wait), "Cache-Control": "no-store" } });
}
