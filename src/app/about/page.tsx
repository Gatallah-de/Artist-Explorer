import type { Metadata } from "next";
import Link from "next/link";
import Cover from "@/components/Cover";
import MusicLink from "@/components/MusicLink";
import Paint from "@/components/Paint";
import { knownColours } from "@/server/colours";

export const metadata: Metadata = { title: "About", description: "Where the data on Artist Explorer comes from.", alternates: { canonical: "/about" } };

const RECORD = { id: "12fab6b9-4eaf-33b0-963e-cae03ac332fe", title: "Heaven or Las Vegas", sub: "Cocteau Twins, 1990" };

export default function AboutPage() {
  return (
    <>
      <Paint palette={knownColours([RECORD.id])[RECORD.id]} />
      <div className="wrap hero">
        <div className="say">
          <h1 className="name">About</h1>
          <p className="bio">Artist Explorer shows who played, sang and recorded an album, and what else an artist has made.</p>
          <p className="bio">Every page takes its colours from the album cover. This one uses <MusicLink kind="album" {...RECORD} cover={RECORD.id}>{RECORD.title}</MusicLink> by Cocteau Twins.</p>
        </div>
        <span className="big wide-only"><Cover id={RECORD.id} title={RECORD.title} sizes="45vw" decorative /></span>
      </div>
      <section className="two" aria-labelledby="data-h">
        <div className="wrap">
          <h2 id="data-h">Where the data comes from</h2>
          <p className="bio">
            Albums and credits are from <a href="https://musicbrainz.org">MusicBrainz</a>, which anyone can edit. Play counts and similar artists are
            from <a href="https://listenbrainz.org">ListenBrainz</a>, covers from the <a href="https://coverartarchive.org">Cover Art Archive</a> and
            texts from <a href="https://www.wikipedia.org">Wikipedia</a>. Covers belong to their owners.
          </p>
          <p className="bio">If a credit is wrong or missing, fix it on MusicBrainz. It shows up here within about a month.</p>
        </div>
      </section>
      <section className="wrap part" aria-labelledby="privacy-h">
        <h2 id="privacy-h">Privacy</h2>
        <p className="bio">There is no login and no tracking, and your favourites stay in this browser. The site itself sets no cookies, but Spotify does once you play a song. <Link href="/privacy">More about privacy</Link></p>
        <p className="bio">Built by George. The code is on <a href="https://github.com/Gatallah-de/Artist-Explorer">GitHub</a>.</p>
      </section>
    </>
  );
}
