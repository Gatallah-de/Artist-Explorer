"use client";
// The button that saves an album or artist as a favourite.
// Used by the pages of albums and artists, and by shared crates.
import { addFavorite, toggleFavorite, useFavorites } from "@/lib/favorites";
import type { Kind } from "@/lib/ids";

type Props = { kind: Kind; id: string; title: string; cover?: string | undefined; /** For lists of other people: a second click removes nothing */ keep?: boolean; /** Under a cover */ small?: boolean };

export default function FavButton({ kind, id, title, cover, keep, small }: Props) {
  const saved = useFavorites().some((f) => f.kind === kind && f.id === id);
  const label = saved ? "In your favourites" : "Add to favourites";
  return (
    <button
      type="button"
      className={small ? "text" : "button"}
      aria-label={small ? `${label}: ${title}` : undefined}
      aria-disabled={(keep && saved) || undefined}
      onClick={() => (keep ? addFavorite : toggleFavorite)({ kind, id, title, ...(cover ? { cover } : {}) })}
    >
      {!small && <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"><path d="M12 20.5S3 15 3 8.8A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 9 2.2c0 6.2-9 11.7-9 11.7Z" /></svg>}
      {label}
    </button>
  );
}
