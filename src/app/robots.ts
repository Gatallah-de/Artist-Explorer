// Tells search engines which pages to leave alone.
// Search engines read it at /robots.txt.
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  // Every person takes a slow request to MusicBrainz, too many for crawlers
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/person/"] }], sitemap: `${SITE_URL}/sitemap.xml` };
}
