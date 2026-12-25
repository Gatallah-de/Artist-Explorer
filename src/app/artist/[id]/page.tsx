import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import Cover from "@/components/Cover";
import FavButton from "@/components/FavButton";
import Hero from "@/components/Hero";
import Loading, { Rows } from "@/components/Loading";
import MusicLink from "@/components/MusicLink";
import OldLink from "@/components/OldLink";
import TryAgain from "@/components/TryAgain";
import { clock } from "@/lib/format";
import { isMbid, isSpotifyId } from "@/lib/ids";
import { inTime, PATIENCE, within } from "@/server/cache";
import { knownArtist } from "@/server/known";
import { getArtist, getBio, getSimilar, getTopTracks, type Artist } from "@/server/music";

export const maxDuration = 60;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!isMbid(id)) return { title: "Artist", robots: { index: false } };
  const artist = await inTime(getArtist(id)).catch(() => null);
  if (!artist) return { title: knownArtist(id)?.title ?? "Artist" };
  const cover = artist.albums.at(-1)?.id;
  const description = `Albums, most played songs and similar artists for ${artist.name}.`;
  return {
    title: artist.name,
    description,
    alternates: { canonical: `/artist/${artist.id}` },
    openGraph: { title: artist.name, description, ...(cover ? { images: [`/cover/${cover}/640.webp`] } : {}) },
  };
}

export default async function ArtistPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (isSpotifyId(id)) return <OldLink kind="artist" id={id} title={String((await searchParams).t ?? "").slice(0, 200)} />;
  if (!isMbid(id)) notFound();
  const until = Date.now() + PATIENCE;
  // These don’t need the artist data, so they start right away
  getTopTracks(id).catch(() => undefined);
  getSimilar(id).catch(() => undefined);
  // A short head start: if the data is quick, the page arrives complete and with the right status code.
  if ((await within(getArtist(id), 200)) === null) notFound();
  return (
    <Suspense fallback={<Loading id={id} known={knownArtist(id)} />}>
      <ArtistView id={id} until={until} />
    </Suspense>
  );
}

async function ArtistView({ id, until }: { id: string; until: number }) {
  let artist: Artist | null;
  try {
    artist = await inTime(getArtist(id), until);
  } catch {
    const known = knownArtist(id);
    return (
      <div className="space-y-6">
        {known && <Hero size="lg" align="start" title={known.title} cover={known.cover} />}
        <TryAgain>This artist didn’t load. The music database is busy right now.</TryAgain>
      </div>
    );
  }
  if (!artist) notFound();
  if (artist.id !== id) permanentRedirect(`/artist/${artist.id}`); // merged in MusicBrainz

  const { name, area, begin, end, group, genres } = artist;
  const list = artist.albums.length ? artist.albums : artist.eps;
  const cover = knownArtist(id)?.cover ?? list.at(-1)?.id;
  const facts = [area, begin && `${group ? "formed" : "born"} ${begin}`, end && `${group ? "split up" : "died"} ${end}`].filter(Boolean).join(", ");

  return (
    <div className="space-y-8 md:space-y-12 lg:space-y-16">
      <Hero
        size="lg"
        align="start"
        title={name}
        subtitle={facts.charAt(0).toUpperCase() + facts.slice(1)}
        chips={genres}
        cover={cover}
        rightSlot={<FavButton kind="artist" id={id} title={name} cover={cover} />}
      />

      <section className="grid items-stretch gap-6 lg:grid-cols-2 lg:gap-8">
        <article className="card min-w-0 p-5 sm:p-6" aria-labelledby="about-h">
          <h2 id="about-h" className="mb-3 text-xl font-semibold">About</h2>
          <Suspense fallback={<p role="status" className="text-sm text-muted">Loading the text from Wikipedia</p>}>
            <About name={name} wikidata={artist.wikidata} until={until} />
          </Suspense>
          <Suspense><Similar id={id} until={until} /></Suspense>
        </article>
        <Suspense fallback={<Rows label="Loading the most played songs" />}><TopTracks id={id} until={until} /></Suspense>
      </section>

      <section aria-labelledby="albums-h" className="space-y-4">
        <h2 id="albums-h" className="text-2xl font-semibold">{artist.albums.length || !list.length ? "Albums" : "EPs"}</h2>
        {list.length === 0 ? (
          <p className="text-sm text-muted">MusicBrainz lists no albums for {name}.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 lg:gap-6">
            {[...list].reverse().map((a) => (
              <MusicLink key={a.id} kind="album" id={a.id} title={a.title} sub={[name, a.year].join(", ")} cover={a.id} className="overflow-hidden rounded-2xl border border-token bg-[#111321]">
                <Cover id={a.id} title={a.title} sizes="(min-width:1024px) 220px, (min-width:640px) 33vw, 50vw" className="aspect-square w-full" />
                <div className="min-h-[84px] p-3">
                  <div className="line-clamp-2 font-medium" title={a.title}>{a.title}</div>
                  <div className="mt-1 text-xs text-muted">{a.year}</div>
                </div>
              </MusicLink>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

async function About({ name, wikidata, until }: { name: string; wikidata?: string | undefined; until: number }) {
  let bio;
  try {
    bio = wikidata ? await inTime(getBio(wikidata), until) : null;
  } catch {
    return <TryAgain>The text from Wikipedia didn’t load.</TryAgain>;
  }
  if (!bio) return <p className="text-sm text-muted">There is no Wikipedia article about {name}.</p>;
  return (
    <>
      <p className="break-words text-[0.95rem] leading-relaxed text-muted">{bio.text}</p>
      <p className="mt-3 text-sm text-muted">
        From <a href={bio.url} className="underline underline-offset-4">Wikipedia</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" className="underline underline-offset-4">CC BY-SA</a>
      </p>
    </>
  );
}

async function Similar({ id, until }: { id: string; until: number }) {
  const artists = await inTime(getSimilar(id), until).catch(() => []);
  if (!artists.length) return null;
  return (
    <>
      <h2 className="mb-3 mt-8 text-xl font-semibold">Similar artists</h2>
      <ul className="flex flex-wrap gap-2">
        {artists.map((a) => <li key={a.id}><MusicLink kind="artist" id={a.id} title={a.name} className="chip">{a.name}</MusicLink></li>)}
      </ul>
    </>
  );
}

async function TopTracks({ id, until }: { id: string; until: number }) {
  const tracks = await inTime(getTopTracks(id), until).catch(() => null);
  return (
    <article className="card min-w-0 p-5 sm:p-6" aria-labelledby="tracks-h">
      <h2 id="tracks-h" className="mb-2 text-xl font-semibold">Most played songs</h2>
      {!tracks ? (
        <TryAgain>The songs didn’t load.</TryAgain>
      ) : tracks.length === 0 ? (
        <p className="text-sm text-muted">No plays on ListenBrainz yet.</p>
      ) : (
        <ol className="divide-y divide-white/5">
          {tracks.map((t, i) => (
            <li key={t.id} className="flex items-center gap-3 py-3">
              <span className="w-6 shrink-0 text-right text-xs tabular-nums text-muted">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" title={t.title}>{t.title}</span>
                {t.album && <span className="block truncate text-xs text-muted">{t.album}</span>}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-muted">{clock(t.ms)}</span>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
