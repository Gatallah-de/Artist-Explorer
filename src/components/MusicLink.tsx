"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { isSpotifyId, type Kind } from "@/lib/ids";
import { replaceFavorite } from "@/lib/favorites";

export type Glimpse = { title: string; sub?: string | undefined; cover?: string | undefined };

const seen = new Map<string, Glimpse>();
export const remember = (id: string, glimpse: Glimpse) => void seen.set(id, glimpse);
export const recall = (id: string) => seen.get(id);

type Props = Glimpse & { kind: Kind; id: string; className?: string; children: ReactNode; label?: string; replaces?: string };

/** Link to an artist or album. Remembers what it showed, so the next page starts with that. */
export default function MusicLink({ kind, id, title, sub, cover, className, children, label, replaces }: Props) {
  return (
    <Link
      // The title helps to find old items that MusicBrainz has no Spotify link for
      href={`/${kind}/${id}${isSpotifyId(id) ? `?t=${encodeURIComponent(title)}` : ""}`}
      prefetch={false}
      className={className}
      aria-label={label}
      onClick={() => {
        remember(id, { title, sub, cover });
        if (replaces) replaceFavorite(replaces, { kind, id, title, ...(cover ? { cover } : {}) });
      }}
    >
      {children}
    </Link>
  );
}
