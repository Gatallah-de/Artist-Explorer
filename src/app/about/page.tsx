import type { Metadata } from "next";
import Link from "next/link";
import Paint from "@/components/Paint";

export const metadata: Metadata = { title: "About", description: "Where the data on Back Cover comes from.", alternates: { canonical: "/about" } };

export default function AboutPage() {
  return (
    <>
      <Paint />
      <div className="wrap hero">
        <div className="say">
          <h1 className="name">About</h1>
          <p className="bio">Back Cover shows who played, sang and recorded an album, and what else an artist has made.</p>
          <p className="bio">Album and artist pages take their colours from the covers.</p>
        </div>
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
        <p className="bio">Built by George. The code is on <a href="https://github.com/Gatallah-de/back-cover">GitHub</a>.</p>
      </section>
    </>
  );
}
