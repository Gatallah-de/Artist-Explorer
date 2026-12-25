import type { Metadata } from "next";

export const metadata: Metadata = { title: "About", description: "Where the data on Artist Explorer comes from.", alternates: { canonical: "/about" } };

const A = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} className="underline underline-offset-4">{children}</a>;

export default function AboutPage() {
  return (
    <div className="max-w-2xl space-y-8 leading-relaxed">
      <h1 className="text-2xl font-semibold">About</h1>
      <p>Artist Explorer shows an artist’s albums and who played, sang and recorded them.</p>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Where the data comes from</h2>
        <p>
          Albums and credits are from <A href="https://musicbrainz.org">MusicBrainz</A>, which anyone can edit. Play counts and similar artists are
          from <A href="https://listenbrainz.org">ListenBrainz</A>, covers from the <A href="https://coverartarchive.org">Cover Art Archive</A> and
          texts from <A href="https://www.wikipedia.org">Wikipedia</A>. Covers belong to their owners.
        </p>
        <p>If a credit is wrong or missing, fix it on MusicBrainz. It shows up here within about a month.</p>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Privacy</h2>
        <p>There is no login, no tracking and there are no cookies. Your favorites stay in this browser.</p>
      </section>
      <p>Built by George Atallah. The code is on <A href="https://github.com/Gatallah-de/Artist-Explorer">GitHub</A>.</p>
    </div>
  );
}
