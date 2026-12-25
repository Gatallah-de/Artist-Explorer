import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Rethink_Sans } from "next/font/google";
import Header from "@/components/Header";
import Motion from "@/components/Motion";
import Player, { SkipToPlayer } from "@/components/Player";
import { themeCss } from "@/lib/colours";
import { ConvertFavorites } from "@/lib/favorites";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const font = Rethink_Sans({ subsets: ["latin", "latin-ext"], display: "swap", variable: "--font" });

const description = "Look up an artist or album and see who played on it.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Artist Explorer", template: "%s — Artist Explorer" },
  description,
  openGraph: { title: "Artist Explorer", description, type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={font.variable}>
      <body>
        {/* Colours until a page sets its own */}
        <style>{themeCss()}</style>
        <a href="#main" className="skip">Skip to content</a>
        <SkipToPlayer />
        <ConvertFavorites />
        <Header />
        <main id="main" tabIndex={-1}>{children}</main>
        <footer className="wrap">
          Data from <a href="https://musicbrainz.org">MusicBrainz</a> and <a href="https://listenbrainz.org">ListenBrainz</a>, covers from the <a href="https://coverartarchive.org">Cover Art Archive</a>, texts from <a href="https://www.wikipedia.org">Wikipedia</a>. Covers belong to their owners. <Link href="/privacy">Privacy</Link>
        </footer>
        <Player />
        <Motion />
      </body>
    </html>
  );
}
