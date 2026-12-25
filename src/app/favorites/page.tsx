"use client";
import Cover from "@/components/Cover";
import MusicLink from "@/components/MusicLink";
import { removeFavorite, useFavorites, type Favorite } from "@/lib/favorites";

export default function FavoritesPage() {
  const favorites = [...useFavorites()].sort((a, b) => a.title.localeCompare(b.title));
  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-semibold">Your favorites</h1>
      {favorites.length === 0 && <p className="text-muted">Nothing saved yet. Use the heart on an artist or album page. The list stays in this browser.</p>}
      <Group title="Artists" items={favorites.filter((f) => f.kind === "artist")} />
      <Group title="Albums" items={favorites.filter((f) => f.kind === "album")} />
    </div>
  );
}

function Group({ title, items }: { title: string; items: Favorite[] }) {
  if (!items.length) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">{title} <span className="font-normal text-muted">({items.length})</span></h2>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 lg:gap-6">
        {items.map((f) => (
          <li key={f.id} className="overflow-hidden rounded-2xl border border-token bg-[#111321]">
            <MusicLink kind={f.kind} id={f.id} title={f.title} cover={f.cover} className="block">
              <Cover id={f.cover} title={f.title} sizes="(min-width:1024px) 220px, (min-width:640px) 33vw, 50vw" decorative className="aspect-square w-full" />
              <span className="line-clamp-2 block p-3 font-medium">{f.title}</span>
            </MusicLink>
            <button type="button" className="min-h-[44px] px-3 text-sm text-muted underline" aria-label={`Remove ${f.title}`} onClick={() => removeFavorite(f.kind, f.id)}>Remove</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
