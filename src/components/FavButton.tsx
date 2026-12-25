"use client";
import { toggleFavorite, useFavorites } from "@/lib/favorites";
import type { Kind } from "@/lib/ids";

type Props = { kind: Kind; id: string; title: string; cover?: string | undefined };

export default function FavButton({ kind, id, title, cover }: Props) {
  const fav = useFavorites().some((f) => f.kind === kind && f.id === id);
  return (
    <button
      type="button"
      onClick={() => toggleFavorite({ kind, id, title, ...(cover ? { cover } : {}) })}
      className={`rounded-full p-3 transition-colors ${fav ? "bg-[rgba(124,58,237,.15)] text-[var(--accent)]" : "bg-[rgba(255,255,255,.04)] text-muted hover:text-[var(--accent)]"}`}
      aria-label={fav ? `Remove ${title} from favorites` : `Add ${title} to favorites`}
      aria-pressed={fav}
    >
      <svg aria-hidden className="h-5 w-5" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor" fill={fav ? "currentColor" : "none"}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.239-4.5-5-4.5-1.657 0-3.094.795-4 2.016C11.094 4.545 9.657 3.75 8 3.75c-2.761 0-5 2.015-5 4.5 0 5.25 9 12 9 12s9-6.75 9-12z" />
      </svg>
    </button>
  );
}
