// The best-known artists and albums, packed into one file.
// Loaded by Search when someone clicks into it.
import famous from "@/data/famous.json";
import type { Packed } from "@/lib/find";

export const dynamic = "force-static";
const ALBUMS = 5000;

/** The search loads this when someone clicks into it, so well-known names show at once. */
export function GET() {
  const artists = famous.artists as [string, string, number][];
  const albums = (famous.albums as [string, string, string, number, number][]).slice(0, ALBUMS);
  const by = [...new Set(albums.map((a) => a[2]))];
  const at = new Map(by.map((name, i) => [name, i]));
  const heard = (n: number) => Math.round(Math.log10(n + 1) * 20);
  const packed: Packed = {
    ids: Buffer.from([...artists, ...albums].map((a) => a[0].replace(/-/g, "")).join(""), "hex").toString("base64"),
    artists: artists.map((a) => a[1]), artistsHeard: artists.map((a) => heard(a[2])),
    by,
    albums: albums.map((a) => a[1]), albumsBy: albums.map((a) => at.get(a[2])!), albumsYear: albums.map((a) => a[3] || 0), albumsHeard: albums.map((a) => heard(a[4])),
  };
  return Response.json(packed, { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } });
}
