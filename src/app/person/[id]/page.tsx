// The page of someone from the credits: the other albums they are on, and what they did there.
// Next.js shows it at /person/<MusicBrainz ID>. Linked from the credits.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AlbumGrid from "@/components/AlbumGrid";
import Cover from "@/components/Cover";
import Fitted from "@/components/Fitted";
import Loading, { Lines } from "@/components/Loading";
import MusicLink from "@/components/MusicLink";
import { LatePaint } from "@/components/Paint";
import TryAgain from "@/components/TryAgain";
import type { Palettes } from "@/lib/colours";
import { isMbid } from "@/lib/ids";
import { didText } from "@/lib/roles";
import { preview } from "@/lib/preview";
import { deadline, inTime, within } from "@/server/cache";
import { coloursOf, knownColours, tintOf } from "@/server/colours";
import { getCreditsOf, getPerson, knownPerson, type Full, type Person } from "@/server/people";

export const maxDuration = 60;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!isMbid(id)) return { title: "Nothing found" };
  const name = (knownPerson(id) ?? (await inTime(getCreditsOf(id)).catch(() => null)))?.name;
  if (!name) return { title: "Musician" };
  const description = `Albums with ${name} in the credits, and what they did on each.`;
  return { title: name, description, alternates: { canonical: `/person/${id}` }, openGraph: preview({ title: name, description }, knownPerson(id)?.works[0]?.id) };
}

/** Someone from the credits: the other albums they are on, and what they did there. */
export default async function PersonPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isMbid(id)) notFound();
  const from = String((await searchParams).from ?? "");
  const until = deadline();
  const loading = getPerson(id, until);
  if ((await within(getCreditsOf(id), 200)) === null) notFound();
  const others = <P extends Person>(p: P): P => ({ ...p, works: p.works.filter((w) => w.id !== from) });
  const indexed = knownPerson(id);
  const known = indexed && others(indexed);
  const cover = known?.works[0]?.id;
  // The cover stays the same when the rest arrives, so the page doesn’t change colour while you read
  const later = coloursOf([cover], until);
  const shared = { id, came: isMbid(from), cover, until, later };
  return (
    <Suspense fallback={known ? <View {...shared} person={known}><Lines count={2}>Loading the other albums</Lines></View> : <Loading id={id} page="person" colours={{}} later={Promise.resolve({})} what="albums" />}>
      <Complete {...shared} known={known} loading={inTime(loading, until).then((p) => p && others(p), () => undefined)} />
    </Suspense>
  );
}

type Shared = { id: string; came: boolean; cover: string | undefined; until: number; later: Promise<Palettes> };

async function Complete({ known, loading, ...shared }: Shared & { known: Person | undefined; loading: Promise<Full | null | undefined> }) {
  const person = await loading;
  if (person === null) notFound();
  if (person) {
    const cover = shared.cover ?? person.works[0]?.id;
    return <View {...shared} person={person} cover={cover} later={shared.cover ? shared.later : coloursOf([cover], shared.until)}>
      {person.partial && <TryAgain>Some albums are still missing, because the music database is busy right now.</TryAgain>}
    </View>;
  }
  const again = <TryAgain>{known ? "These are the best-known albums. The rest didn’t load, because the music database is busy right now." : "The music database is busy right now."}</TryAgain>;
  if (known) return <View {...shared} person={known}>{again}</View>;
  return <Loading id={shared.id} page="person" known={{ title: "This page didn’t load" }} colours={{}} later={Promise.resolve({})} what="albums" instead={again} />;
}

function View({ id, came, person, cover, later, children }: Shared & { person: Person & { more?: boolean }; children?: React.ReactNode }) {
  const { name, works, artist } = person;
  const top = works.find((w) => w.id === cover);
  const count = `${works.length} ${came ? "other " : ""}${works.length === 1 ? "album" : "albums"}`;
  return (
    <>
      <LatePaint id={cover ?? ""} colours={knownColours([cover])} later={later} />
      <div className="wrap hero small">
        <div className="say">
          <h1 className="name"><Fitted>{name}</Fitted></h1>
          {!children && <p>{works.length ? `In the credits of ${person.more ? "at least " : ""}${count}.` : `MusicBrainz has no ${came ? "other " : ""}albums with ${name} yet.`}</p>}
          {artist && <p><MusicLink kind="artist" id={id} title={name}>{name}’s own records</MusicLink></p>}
          {children}
        </div>
        {top && (
          <MusicLink kind="album" id={top.id} title={top.title} sub={top.by} cover={top.id} className="big wide-only" label={`Open ${top.title}`}>
            <Cover id={top.id} title={top.title} sizes="(min-width:821px) 360px, 1px" eager decorative />
          </MusicLink>
        )}
      </div>
      {works.length > 0 && (
        <div className="wrap part">
          <AlbumGrid title={came ? "Other albums" : "Albums"} albums={works.map((w) => {
            const sub = [w.by, w.year].filter(Boolean).join(", ");
            return { id: w.id, title: w.title, sub, line: sub, did: didText(w.roles), tint: tintOf(w.id), year: w.year, plays: w.plays };
          })} sorted />
        </div>
      )}
    </>
  );
}
