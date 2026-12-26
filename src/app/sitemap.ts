// The list of pages for search engines.
// Search engines read it at /sitemap.xml.
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { knownIds } from "@/server/known";

export default function sitemap(): MetadataRoute.Sitemap {
  const { artists, albums } = knownIds();
  return ["/", "/explore", "/explore/connected", "/explore/colour", "/explore/years", "/about", "/privacy", ...artists.map((id) => `/artist/${id}`), ...albums.map((id) => `/album/${id}`)].map((path) => ({ url: SITE_URL + path }));
}
