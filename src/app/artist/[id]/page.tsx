import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import AlbumGrid from "@/components/AlbumGrid";
import ArtistRecords from "@/components/ArtistRecords";
import Bio from "@/components/Bio";
import CleanAddress from "@/components/CleanAddress";
import Cover from "@/components/Cover";
import FavButton from "@/components/FavButton";
import Fitted from "@/components/Fitted";
import Loading, { Lines } from "@/components/Loading";
import MusicLink from "@/components/MusicLink";
import OldLink from "@/components/OldLink";
import { LatePaint } from "@/components/Paint";
import PlayButton, { PlayNote } from "@/components/PlayButton";
import TrackRow from "@/components/TrackRow";
import TryAgain from "@/components/TryAgain";
import { cleanText, saysYears } from "@/lib/bio";
import { isMbid, isSpotifyId, plain } from "@/lib/ids";
import { deadline, inTime, within } from "@/server/cache";
import { coloursEach, coloursOf, knownColours, tintOf } from "@/server/colours";
import { glimpseOf, knownArtist } from "@/server/known";
import { getPlayable, songList } from "@/server/spotify";
import { getArtist, getBio, getSimilar, getTopTracks, type Artist, type Bio as Text, type Release } from "@/server/music";

export const maxDuration = 60;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string | string[]; by?: string | string[] }> };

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
  const until = deadline((await searchParams).by);
  // These don’t need the artist data, so they start right away
  getTopTracks(id).catch(() => undefined);
  getSimilar(id).catch(() => undefined);
  // A short head start: if the data is quick, the page arrives complete and with the right status code.
  const quick = await within(getArtist(id), 200);
  if (quick === null) notFound();
  const known = glimpseOf("artist", id);
  return (
    <>
      <CleanAddress />
      <Suspense fallback={<Loading id={id} page="artist" known={known} colours={knownColours([known?.cover])} later={coloursOf([known?.cover], until)} what="albums and songs" />}>
        <ArtistView id={id} until={until} waited={!quick} />
      </Suspense>
    </>
  );
}

/** "1998-03" as a fraction of years, to space the stripes. */
const years = (r: Release) => Date.parse(r.date!.length === 4 ? `${r.date}-07-01` : r.date!) / 31_556_952_000;

async function ArtistView({ id, until, waited }: { id: string; until: number; waited: boolean }) {
  let artist: Artist | null;
  try {
    artist = await inTime(getArtist(id), until);
  } catch {
    const known = knownArtist(id);
    return (
      <div className="wrap hero">
        <LatePaint id={known?.cover ?? ""} colours={knownColours([known?.cover])} later={coloursOf([known?.cover], until)} />
        <div className="say">
          <h1 className="name"><Fitted>{known?.title ?? "This artist didn’t load"}</Fitted></h1>
          <TryAgain>{known ? "The rest didn’t load. " : ""}The music database is busy right now.</TryAgain>
        </div>
        {known?.cover && <span className="big"><Cover id={known.cover} title={known.title} sizes="(min-width:820px) 45vw, 90vw" decorative /></span>}
      </div>
    );
  }
  if (!artist) notFound();
  if (artist.id !== id) permanentRedirect(`/artist/${artist.id}`); // merged in MusicBrainz

  const { name, area, begin, end, group, genres } = artist;
  const list = artist.albums.length ? artist.albums : artist.eps;
  const cover = knownArtist(id)?.cover ?? list.at(-1)?.id;
  // The open record first, then its neighbours: on a small screen those are the ones in sight
  const ids = list.map((a) => a.id);
  const open = Math.max(0, ids.indexOf(cover ?? ""));
  const colours = coloursEach([...ids].sort((a, b) => Math.abs(ids.indexOf(a) - open) - Math.abs(ids.indexOf(b) - open)), until);
  // undefined: didn’t load, null: there is no article
  const bio = (artist.wikidata ? inTime(getBio(artist.wikidata), until) : Promise.resolve(null)).then(
    (found) => found && { ...found, text: cleanText(found.text) }, () => undefined);
  const facts = (years?: { begin: boolean; end: boolean }) => {
    const parts = [area, years && !years.begin && begin && `${group ? "formed" : "born"} ${begin}`, years && !years.end && end && `${group ? "split up" : "died"} ${end}`];
    const sentence = (s: string) => (s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}. ` : "");
    return sentence(parts.filter(Boolean).join(", ")) + sentence(genres.join(", "));
  };

  const items = list.map((a, i) => {
    const next = list[i + 1];
    return { id: a.id, title: a.title, sub: `${name}, ${a.year}`, wide: next ? Math.max(0.25, Math.round((years(next) - years(a)) * 100) / 100) : 1 };
  });
  // What isn't there yet gets a place of fixed size, or goes to the end: nothing may push the page around
  const [bioNow, similarNow] = await Promise.all([within(bio, waited ? 0 : 60), within(getSimilar(id), waited ? 0 : 60)]);
  const late = waited || bioNow === undefined;
  const albumOf = (title?: string) => list.find((a) => title && plain(a.title) === plain(title))?.id;
  const span = list.length > 1 ? `${list[0]!.year} to ${list.at(-1)!.year}. The wider the stripe, the longer until the next one.` : "";

  return (
    <>
      <ArtistRecords items={items} first={cover} colours={knownColours(ids)} later={colours} years={span}>
        <h1 className="name"><Fitted>{name}</Fitted></h1>
        <p className={late ? "facts" : undefined}><Suspense fallback={facts()}><Facts bio={bio} life={{ group, begin, end }} facts={facts} /></Suspense></p>
        {late ? (
          <div className="about"><Suspense fallback={<Lines count={5}>Loading the text from Wikipedia</Lines>}><About name={name} bio={bio} fit /></Suspense></div>
        ) : <About name={name} bio={bio} />}
        <FavButton kind="artist" id={id} title={name} cover={cover} />
      </ArtistRecords>
      {similarNow && <Similar id={id} until={until} />}
      <div className="wrap part split">
        {list.length === 0 ? (
          <section><h2>Albums</h2><p>MusicBrainz lists no albums for {name}.</p></section>
        ) : (
          <AlbumGrid title={artist.albums.length ? "Albums" : "EPs"} albums={list.map((a) => ({ id: a.id, title: a.title, sub: `${name}, ${a.year}`, year: a.year, plays: a.plays, tint: tintOf(a.id) }))} />
        )}
        <Suspense fallback={<section><h2>Most played songs</h2><Lines>Loading the songs</Lines></section>}><TopTracks id={id} name={name} until={until} albumOf={albumOf} /></Suspense>
      </div>
      {!similarNow && <Suspense><Similar id={id} until={until} /></Suspense>}
    </>
  );
}

type MaybeBio = Promise<Text | null | undefined>;

/** Our own years, unless the text from Wikipedia gives them: the two often disagree. */
async function Facts({ bio, life, facts }: { bio: MaybeBio; life: Parameters<typeof saysYears>[1]; facts: (years: { begin: boolean; end: boolean }) => string }) {
  return facts(saysYears((await bio)?.text ?? "", life));
}

/** `fit`: into a place of fixed size, with a button for the rest. */
async function About({ name, bio: loading, fit = false }: { name: string; bio: MaybeBio; fit?: boolean }) {
  const bio = await loading;
  if (bio === undefined) return <TryAgain>The text from Wikipedia didn’t load.</TryAgain>;
  if (!bio) return <p>There is no Wikipedia article about {name}.</p>;
  const text = <p className="bio">{bio.text} <small>From <a href={bio.url}>Wikipedia</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA</a></small></p>;
  return fit ? <Bio>{text}</Bio> : text;
}

async function Similar({ id, until }: { id: string; until: number }) {
  const artists = await inTime(getSimilar(id), until).catch(() => []);
  if (!artists.length) return null;
  return (
    <section className="two" aria-labelledby="similar-h">
      <div className="wrap">
        <h2 id="similar-h">Similar artists</h2>
        <ul className="names">{artists.map((a) => <li key={a.id}><MusicLink kind="artist" id={a.id} title={a.name}>{a.name}</MusicLink></li>)}</ul>
      </div>
    </section>
  );
}

async function TopTracks({ id, name, until, albumOf }: { id: string; name: string; until: number; albumOf: (title?: string) => string | undefined }) {
  const tracks = await inTime(getTopTracks(id), until).catch(() => null);
  const spotify = inTime(getPlayable(name, songList(tracks ?? [])), until).catch(() => []);
  const longest = Math.max(1, ...(tracks ?? []).map((t) => t.ms ?? 0));
  return (
    <section aria-labelledby="tracks-h">
      <h2 id="tracks-h">Most played songs</h2>
      {!tracks ? (
        <TryAgain>The songs didn’t load.</TryAgain>
      ) : tracks.length === 0 ? (
        <p>No plays on ListenBrainz yet.</p>
      ) : (
        <>
        <PlayNote ids={spotify} />
        <ol className="tracks">
          {tracks.map((t, i) => <TrackRow key={t.id} n={i + 1} title={t.title} sub={t.album} ms={t.ms} longest={longest}><PlayButton ids={spotify} at={i} title={t.title} album={albumOf(t.album)} /></TrackRow>)}
        </ol>
        </>
      )}
    </section>
  );
}
