// How two people or bands are connected, album by album.
// Next.js shows it at /explore/connected.
import type { Metadata } from "next";
import Link from "next/link";
import Chain from "@/components/Chain";
import Connect from "@/components/Connect";
import Examples from "@/components/Examples";
import Paint from "@/components/Paint";
import Share from "@/components/Share";
import { themeOf } from "@/lib/colours";
import { connectedHref } from "@/lib/connect";
import { preview } from "@/lib/preview";
import { knownColours } from "@/server/colours";
import { connection, sideOf } from "@/server/connections";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const title = "How are they connected?";
const description = "Pick two people or bands and see which albums connect them.";

async function read({ searchParams }: Props) {
  const { from, to, way } = await searchParams;
  const n = Math.floor(Number(way));
  const asked = Boolean(from || to);
  const [a, b] = [sideOf(String(from)), sideOf(String(to))];
  return { asked, a, b, way: n >= 1 && n < 100 ? n : 1 };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { asked, a, b, way } = await read(props);
  if (!asked || !a || !b) return { title, description, alternates: { canonical: "/explore/connected" }, openGraph: preview({ title, description }) };
  const names = `${a.name} and ${b.name}`;
  const found = connection(a.id, b.id, way);
  const albums = found?.steps.filter((s) => s.kind === "album") ?? [];
  const text = albums.length ? `Connected through ${albums.map((s) => s.title).join(", ")}.` : description;
  return { title: names, description: text, alternates: { canonical: "/explore/connected" }, openGraph: preview({ title: `How are ${names} connected?`, description: text }, albums[0]?.id) };
}

/** The shortest way from one name to another over shared albums. */
export default async function ConnectedPage(props: Props) {
  const { asked, a, b, way } = await read(props);
  const found = a && b && connection(a.id, b.id, way);
  const steps = found ? found.steps : [];
  const ids = steps.flatMap((s) => (s.kind === "album" ? [s.id] : []));
  const colours = knownColours(ids);
  const palette = colours[ids.find((id) => colours[id]) ?? ""];
  const at = found ? ((way - 1) % found.ways) + 1 : 1;
  return (
    <>
      <Paint palette={palette} />
      <div className="wrap ask">
        <h1 className={asked ? "line" : "name"}>{title}</h1>
        {!asked && <p className="bio">{description}</p>}
        <Connect key={`${a?.id} ${b?.id}`} from={a} to={b} />
      </div>
      {asked && (
        <section aria-labelledby="way-h">
          <div className="wrap result">
            <h2 id="way-h" className="name">{a && b ? `${a.name} and ${b.name}` : "Not in our list"}</h2>
            <p>{!a || !b ? "We don’t have credits for one of these names. Try another one."
              : !found ? "We found no way between them. Our list has about 8,500 albums and doesn’t know everything."
              : found.line ?? (found.albums === 1 ? "They are on the same album." : `Connected through ${found.albums} albums.`)}</p>
            {found?.note && <p className="bio">{found.note}</p>}
            {found && steps.length > 0 && (
              <div className="actions">
                {found.ways > 1 && <Link href={connectedHref(a!.id, b!.id, (at % found.ways) + 1)} replace scroll={false} prefetch={false} className="button">Another way</Link>}
                <Share title={`${a!.name} and ${b!.name}`} />
                {found.ways > 1 && <span role="status">Way {at} of {found.ways}</span>}
              </div>
            )}
          </div>
          {steps.length > 0 && <Chain key={at} steps={steps} colours={colours} page={themeOf(palette).bg} />}
        </section>
      )}
      <Examples />
    </>
  );
}
