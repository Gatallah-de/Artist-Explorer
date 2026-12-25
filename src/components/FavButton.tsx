"use client";
import { toggleFavorite, useFavorites } from "@/lib/favorites";
import type { Kind } from "@/lib/ids";

type Props = { kind: Kind; id: string; title: string; cover?: string | undefined };

export default function FavButton({ kind, id, title, cover }: Props) {
  const saved = useFavorites().some((f) => f.kind === kind && f.id === id);
  return (
    <button type="button" className="button" onClick={() => toggleFavorite({ kind, id, title, ...(cover ? { cover } : {}) })}>
      <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"><path d="M12 20.5S3 15 3 8.8A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 9 2.2c0 6.2-9 11.7-9 11.7Z" /></svg>
      {saved ? "In your favourites" : "Add to favourites"}
    </button>
  );
}
