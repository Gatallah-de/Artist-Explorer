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
  // eslint-disable-next-line react-hooks/purity -- runs once per request, on the server
  const until = Date.now() + PATIENCE;
  const found = await within(fromSpotifyId(props.kind, props.id, props.title), 300);
  if (found) permanentRedirect(`/${props.kind}/${found}`);
  return (
    <div className="wrap plain">
      <h1 className="name">{props.title || `Old ${props.kind} link`}</h1>
      <Suspense fallback={<p role="status">This link is from the old version of the site. Looking up the new address, this can take a few seconds.</p>}>
        <LookUp {...props} until={until} />
      </Suspense>
    </div>
  );
}

async function LookUp({ kind, id, title, until }: Props & { until: number }) {
  let found: string | null = null;
  try {
    // Leaves some time for the page itself
    found = await inTime(fromSpotifyId(kind, id, title), until - 1500);
  } catch {
    return <TryAgain>MusicBrainz is busy right now, so we couldn’t look up this old link.</TryAgain>;
  }
  if (found) permanentRedirect(`/${kind}/${found}?by=${until}`);
  const hits = title ? await inTime(search(kind, title), until).then((r) => r.hits, () => []) : [];
  return (
    <>
      <p>We couldn’t find the new address for this old link.{hits.length > 0 && " Is it one of these?"}</p>
      <ul className="choices">
        {hits.map((h) => (
          <li key={h.id}>
            <MusicLink kind={kind} id={h.id} title={h.title} sub={h.sub} cover={h.cover} replaces={id}>{h.title}</MusicLink>
            {h.sub && `, ${h.sub}`}
          </li>
        ))}
      </ul>
      <p>You can also use the search at the top.</p>
    </>
  );
}
