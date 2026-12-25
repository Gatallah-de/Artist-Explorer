// src/app/layout.tsx

import "../styles/globals.css";

import type { Metadata, Viewport } from "next";

import Header from "@/components/Header";
import { ConvertFavorites } from "@/lib/favorites";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: {
    default: "Artist Explorer",
    template: "%s — Artist Explorer",
  },

  description:
    "Look up an artist or album and see who played on it.",

  openGraph: {
    title: "Artist Explorer",
    description: "Look up an artist or album and see who played on it.",
    type: "website",
  },

  twitter: {
    card: "summary_large_image",
  },

  metadataBase: new URL(SITE_URL),
};

export const viewport: Viewport = {
  themeColor: "#0a0c16",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className="
          min-h-screen
          bg-bg text-fg
          antialiased
        "
      >
        {/* Background layers */}
        <div className="site-bg" aria-hidden>
          <div className="site-bg__wash" />
          <div className="site-bg__rims" />
          <div className="site-bg__band" />
          <div className="site-bg__lines" />
          <div className="site-bg__bars" />
          <div className="site-bg__vignette" />
        </div>

        {/* Skip link */}
        <a
          href="#main"
          className="
            sr-only
            focus:not-sr-only
            focus:fixed
            focus:left-4
            focus:top-4
            focus:z-[9999]
            chip
          "
        >
          Skip to content
        </a>

        <ConvertFavorites />
          <div className="flex min-h-screen flex-col">
            <Header />

            <main
              id="main"
              role="main"
              tabIndex={-1}
          className="
  container-x
  page-safe-bottom
  flex-1
  py-6 md:py-10 lg:py-12
"
            >
              {children}
            </main>

            <footer className="container-x pb-24 pt-6 text-xs text-muted md:pb-8">
              Data from <a className="underline" href="https://musicbrainz.org">MusicBrainz</a> and <a className="underline" href="https://listenbrainz.org">ListenBrainz</a>, covers from the <a className="underline" href="https://coverartarchive.org">Cover Art Archive</a>, texts from <a className="underline" href="https://www.wikipedia.org">Wikipedia</a>. Covers belong to their owners.
            </footer>
          </div>
      </body>
    </html>
  );
}
