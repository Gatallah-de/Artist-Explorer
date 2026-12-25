import { permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import type { Kind } from "@/lib/ids";
import { inTime, PATIENCE, within } from "@/server/cache";
import { fromSpotifyId } from "@/server/music";
import { search } from "@/server/search";
import MusicLink from "./MusicLink";
import TryAgain from "./TryAgain";

type Props = { kind: Kind; id: string; title: string };

/** A link with a Spotify ID. Sends people to the new address, for good. */
export default async function OldLink(props: Props) {
  const until = Date.now() + PATIENCE;
  const found = await within(fromSpotifyId(props.kind, props.id, props.title), 300);
  if (found) permanentRedirect(`/${props.kind}/${found}`);
  return (
    <div className="card space-y-4 p-6">
      <h1 className="text-2xl font-semibold">{props.title || `Old ${props.kind} link`}</h1>
      <Suspense fallback={<p role="status" className="text-sm text-muted">This link is from the old version of the site. Looking up the new address, this can take a few seconds.</p>}>
        <LookUp {...props} until={until} />
      </Suspense>
    </div>
  );
}

async function LookUp({ kind, id, title, until }: Props & { until: number }) {
  let found: string | null = null;
  try {
    found = await inTime(fromSpotifyId(kind, id, title), until);
  } catch {
    return <TryAgain>MusicBrainz is busy right now, so we couldn’t look up this old link.</TryAgain>;
  }
  if (found) permanentRedirect(`/${kind}/${found}`);
  const hits = title ? await inTime(search(kind, title), until).catch(() => []) : [];
  return (
    <>
      <p className="text-sm text-muted">We couldn’t find the new address for this old link.{hits.length > 0 && " Is it one of these?"}</p>
      <ul className="space-y-2">
        {hits.map((h) => (
          <li key={h.id}>
            <MusicLink kind={kind} id={h.id} title={h.title} sub={h.sub} cover={h.cover} replaces={id} className="underline">{h.title}</MusicLink>
            {h.sub && <span className="text-sm text-muted">, {h.sub}</span>}
          </li>
        ))}
      </ul>
      <p className="text-sm"><a href="/" className="underline">Search for something else</a></p>
    </>
  );
}
