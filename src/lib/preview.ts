// Title, text and picture for link previews in WhatsApp, Discord and others.
// Used by every page.
import type { Metadata } from "next";

type Text = { title: string; description: string };
export const SITE_TEXT = "See who played on an album, and where else you’ve heard them.";

/** What WhatsApp, Discord and others show for a link: with the cover the page is about, or with the site's own picture. */
export function preview({ title, description }: Text, cover?: string): NonNullable<Metadata["openGraph"]> {
  const image = cover
    ? { url: `/cover/${cover}/preview.jpg`, width: 640, height: 640, type: "image/jpeg", alt: `Cover for ${title}` }
    : { url: "/preview.png", width: 1200, height: 630, type: "image/png", alt: `Back Cover. ${SITE_TEXT}` };
  return { title, description, type: "website", images: [image] };
}
