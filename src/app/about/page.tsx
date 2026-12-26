// The page About, drawn as the back of a sleeve.
// Next.js shows it at /about.
import type { Metadata } from "next";
import Link from "next/link";
import BackSleeve from "@/components/BackSleeve";
import Barcode from "@/components/Barcode";
import Paint from "@/components/Paint";
import { DAY, linesOf } from "@/lib/colours";
import { knownColours } from "@/server/colours";
import { homeRecords } from "@/server/known";
import "./about.css";
import { preview } from "@/lib/preview";

const title = "About";
const description = "What Back Cover shows, where the data comes from and who made it.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/about" }, openGraph: preview({ title: `${title} — Back Cover`, description }) };

export default function AboutPage() {
  const records = homeRecords();
  const colours = knownColours(records.map((r) => r.id));
  const bars = records.flatMap((r) => (colours[r.id] ? [{ ...r, lines: linesOf(colours[r.id]!, DAY.bg) }] : []));
  return (
    <>
      <Paint />
      <BackSleeve>
        <div className="print">
          <div className="top-line">
            <h1>About</h1>
            <p className="number">BC-001<span>Back Cover</span></p>
          </div>
          <div className="sides">
            <div className="side">
              <Track at="A1" title="What it shows">Back Cover shows who played, sang and recorded an album, and what else an artist has made.</Track>
              <Track at="A2" title="Where the data comes from">From free projects that anyone can add to. They are in the credits below.</Track>
            </div>
            <div className="side">
              <Track at="B1" title="Wrong or missing credits">If a credit is wrong or missing, fix it on MusicBrainz. It shows up here within about a month.</Track>
              <Track at="B2" title="Privacy">
                There is no login and no tracking, and your favourites stay in this browser. The site itself sets no cookies, but Spotify does once you play a song. <Link href="/privacy">More about privacy</Link>
              </Track>
            </div>
          </div>
          <div className="foot">
            <div>
              <dl className="made">
                <dt>Made by:</dt><dd>George, <a href="https://github.com/Gatallah-de/back-cover">GitHub</a></dd>
                <dt>Albums, credits</dt><dd><a href="https://musicbrainz.org">MusicBrainz</a></dd>
                <dt>Plays, similar artists</dt><dd><a href="https://listenbrainz.org">ListenBrainz</a></dd>
                <dt>Covers</dt><dd><a href="https://coverartarchive.org">Cover Art Archive</a></dd>
                <dt>Texts</dt><dd><a href="https://www.wikipedia.org">Wikipedia</a></dd>
              </dl>
              <p>Covers belong to their owners.</p>
            </div>
            <Barcode bars={bars}>Album and artist pages take their colours from the covers.</Barcode>
          </div>
        </div>
      </BackSleeve>
    </>
  );
}

function Track({ at, title, children }: { at: string; title: string; children: React.ReactNode }) {
  return <section className="track"><span aria-hidden>{at}</span><h2>{title}</h2><p>{children}</p></section>;
}
