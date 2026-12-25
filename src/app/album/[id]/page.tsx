import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import FavButton from "@/components/FavButton";
import Hero from "@/components/Hero";
import Loading, { Rows } from "@/components/Loading";
import MusicLink from "@/components/MusicLink";
import OldLink from "@/components/OldLink";
import TryAgain from "@/components/TryAgain";
import { clock, longDate } from "@/lib/format";
import { isMbid, isSpotifyId } from "@/lib/ids";
import { inTime, PATIENCE, within } from "@/server/cache";
import { knownAlbum } from "@/server/known";
import { getAlbum, getCredits, type Album } from "@/server/music";

export const maxDuration = 60;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string | string[] }> };

const byline = (album: Album) => album.artists.map((a) => a.name + a.join).join("");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!isMbid(id)) return { title: "Album", robots: { index: false } };
  const album = await inTime(getAlbum(id)).catch(() => null);
  if (!album) return { title: knownAlbum(id)?.title ?? "Album" };
  const title = `${album.title} by ${byline(album)}`;
  const description = `Tracks and credits for ${title}: who played, sang and recorded it.`;
  return {
    title,
    description,
    alternates: { canonical: `/album/${id}` },
    openGraph: { title, description, images: [`/cover/${id}/640.webp`] },
  };
}

export default async function AlbumPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (isSpotifyId(id)) return <OldLink kind="album" id={id} title={String((await searchParams).t ?? "").slice(0, 200)} />;
  if (!isMbid(id)) notFound();
  const until = Date.now() + PATIENCE;
  getCredits(id).catch(() => undefined); // the slowest part, so it starts first
  // A short head start: if the data is quick, the page arrives complete and with the right status code.
  if ((await within(getAlbum(id), 200)) === null) notFound();
  return (
    <Suspense fallback={<Loading id={id} known={knownAlbum(id) ?? { title: "Loading", cover: id }} />}>
      <AlbumView id={id} until={until} />
    </Suspense>
  );
}

async function AlbumView({ id, until }: { id: string; until: number }) {
  let album: Album | null;
  try {
    album = await inTime(getAlbum(id), until);
  } catch {
    const known = knownAlbum(id);
    return (
      <div className="space-y-6">
        {known && <Hero size="lg" align="start" title={known.title} subtitle={known.sub} cover={id} />}
        <TryAgain>This album didn’t load. The music database is busy right now.</TryAgain>
      </div>
    );
  }
  if (!album) notFound();
  const names = byline(album);
  const term = encodeURIComponent(`${album.title} ${names}`);

  return (
    <div className="space-y-10 md:space-y-12">
      <Hero
        size="lg"
        align="start"
        title={album.title}
        subtitle={[names, longDate(album.date)].filter(Boolean).join(", ")}
        cover={id}
        rightSlot={<FavButton kind="album" id={id} title={album.title} cover={id} />}
      />

      <nav className="flex flex-wrap gap-4 text-sm" aria-label="More about this album">
        {album.artists.map((a) => (
          <MusicLink key={a.id} kind="artist" id={a.id} title={a.name} className="underline">More by {a.name}</MusicLink>
        ))}
        <a href={`https://musicbrainz.org/release-group/${id}`} className="underline">MusicBrainz</a>
        <a href={`https://www.discogs.com/search/?type=release&q=${term}`} className="underline">Discogs</a>
        <a href={`https://rateyourmusic.com/search?searchtype=l&searchterm=${term}`} className="underline">Rate Your Music</a>
      </nav>

      <section aria-labelledby="tracks-h" className="card p-6">
        <h2 id="tracks-h" className="mb-4 text-xl font-semibold">Tracks</h2>
        <ol className="divide-y divide-white/5">
          {album.tracks.map((t) => (
            <li key={t.n} className="flex items-baseline gap-4 py-3.5">
              <span className="w-6 shrink-0 text-right text-xs tabular-nums text-muted">{t.n}</span>
              <span className="min-w-0 flex-1 font-medium">{t.title}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted">{clock(t.ms)}</span>
            </li>
          ))}
        </ol>
      </section>

      <Suspense fallback={<Rows label="Loading the credits from MusicBrainz, this can take a few seconds" />}>
        <CreditList id={id} until={until} />
      </Suspense>
    </div>
  );
}

async function CreditList({ id, until }: { id: string; until: number }) {
  let credits;
  let failed = false;
  try {
    credits = await inTime(getCredits(id), until);
  } catch {
    failed = true;
  }
  return (
    <section aria-labelledby="credits-h" className="card p-6">
      <h2 id="credits-h" className="mb-3 text-xl font-semibold">Credits</h2>
      {failed ? (
        <TryAgain>MusicBrainz is busy right now, so the credits didn’t load.</TryAgain>
      ) : !credits?.people.length ? (
        <p className="text-sm text-muted">
          MusicBrainz has no credits for this album yet. <a href={`https://musicbrainz.org/release-group/${id}`} className="underline">Anyone can add them.</a>
        </p>
      ) : (
        <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {credits.people.map((p) => (
            <li key={p.id} className="text-sm">
              <span className="font-medium">{p.name}</span>
              <span className="text-muted">, {p.roles.map((r) => r.role).join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
