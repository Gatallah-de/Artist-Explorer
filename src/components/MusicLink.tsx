"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { isSpotifyId, type Kind } from "@/lib/ids";
import { replaceFavorite } from "@/lib/favorites";
import { leave } from "@/lib/motion";
import { useAhead } from "@/lib/ahead";

export type Glimpse = { title: string; sub?: string | undefined; cover?: string | undefined };

const seen = new Map<string, Glimpse>();
export const remember = (id: string, glimpse: Glimpse) => void seen.set(id, glimpse);
export const recall = (id: string) => seen.get(id);

type Props = Glimpse & { kind: Kind; id: string; className?: string; children: ReactNode; label?: string; replaces?: string; tabIndex?: number };

/** A click that opens the page here, not in a new tab. */
export const opensHere = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/** Link to an artist or album. Remembers what it showed, so the next page starts with that. */
export default function MusicLink({ kind, id, title, sub, cover, className, children, label, replaces, tabIndex }: Props) {
  const href = `/${kind}/${id}${isSpotifyId(id) ? `?t=${encodeURIComponent(title)}` : ""}`;
  const ahead = useAhead(href);
  return (
    <Link
      {...ahead}
      // The title helps to find old items that MusicBrainz has no Spotify link for
      href={href}
      prefetch={false}
      className={className}
      aria-label={label}
      tabIndex={tabIndex}
      onClick={(e) => {
        remember(id, { title, sub, cover });
        if (opensHere(e)) leave(e.currentTarget, href);
        if (replaces) replaceFavorite(replaces, { kind, id, title, ...(cover ? { cover } : {}) });
      }}
    >
      {children}
    </Link>
  );
}
