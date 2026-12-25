// src/app/page.tsx

import Cover from "@/components/Cover";
import MusicLink from "@/components/MusicLink";
import Search from "@/components/Search";
import { SEEDS } from "@/server/known";

// Static, with six other artists every day
export const revalidate = 86400;

export default function HomePage() {
  const examples = [...SEEDS].sort(() => Math.random() - 0.5).slice(0, 6);

  return (
    <div className="flex flex-1 flex-col space-y-10 md:space-y-16 lg:space-y-20">
      {/* HERO */}
      <section
        aria-labelledby="hero-heading"
        className="
          relative overflow-visible
          pt-6 pb-4
          text-center
          md:pt-14 md:pb-8
        "
      >
        <div
          aria-hidden
          className="
            pointer-events-none absolute left-1/2 top-0 -z-10
            h-[220px] w-[100vw]
            -translate-x-1/2
            md:h-[320px]
          "
          style={{
            background:
              "radial-gradient(900px 320px at 50% 0%, rgba(168,85,247,.10), transparent 60%)," +
              "radial-gradient(760px 320px at 50% 0%, rgba(6,182,212,.08), transparent 55%)," +
              "linear-gradient(to bottom, rgba(0,0,0,.06), transparent 45%)",
            filter: "saturate(110%) blur(1px)",
          }}
        />

        <div className="container-x relative z-10">
          <h1
            id="hero-heading"
            className="
              text-fg font-extrabold tracking-wide leading-[1.05]
              text-[clamp(2rem,8vw,3.5rem)]
            "
          >
            Find your{" "}
            <span className="relative inline-block text-gradient">
              favorite artists

              <span
                aria-hidden
                className="
                  mt-1 block h-[3px] rounded-full
                  bg-gradient-to-r
                  from-fuchsia-500/85
                  via-violet-400/85
                  to-cyan-400/85
                "
                style={{
                  boxShadow: "0 0 12px rgba(168,85,247,.28)",
                }}
              />
            </span>
          </h1>

          <p
            className="
              mx-auto mt-3 max-w-lg px-4
              text-sm text-muted
              md:text-base
            "
          >
            Look up an artist or album and see who played on it.
          </p>

          {/* SEARCH */}
          <div className="mx-auto mt-6 max-w-[720px] px-2 md:mt-8 md:px-3">
            <div className="relative isolate">
              <div
                role="search"
                aria-label="Artist or album search"
                className="
                  glass rounded-2xl border border-token
                  p-3 shadow-sm
                  md:p-2
                "
              >
                <Search />
              </div>

              <div
                aria-hidden
                className="
                  pointer-events-none absolute left-1/2 top-full
                  mt-2 h-16 w-[80%]
                  -translate-x-1/2 rounded-full blur-2xl
                  md:h-24
                "
                style={{
                  background:
                    "radial-gradient(60% 60% at 50% 50%, rgba(139,92,246,.10), transparent 70%)",
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* EXAMPLES */}
      <section
        aria-labelledby="examples-heading"
        className="relative isolate"
      >
        <div className="container-x">
          <div className="mb-4 flex items-center justify-center md:mb-6">
            <h2
              id="examples-heading"
              className="
                flex items-center gap-1
                text-sm font-semibold text-muted
                md:text-base
              "
            >
              Explore examples
              <span className="text-fuchsia-400">✦</span>
            </h2>
          </div>

          <ul
  role="list"
  className="
    examples-no-scrollbar
    flex gap-4 overflow-x-auto
    snap-x snap-mandatory
    pb-3 px-1

    md:grid
    md:grid-cols-3
    md:gap-8
    md:overflow-visible
    md:px-0
  "
>
            {examples.map((artist) => {
              return (
                <li
                  key={artist.id}
                  role="listitem"
                  className="
                    min-w-[180px]
                    snap-center

                    sm:min-w-[200px]

                    md:min-w-0
                    md:w-full
                    md:max-w-[230px]
                    md:justify-self-center
                  "
                >
                  <MusicLink kind="artist" id={artist.id} title={artist.name} cover={artist.cover} className="block overflow-hidden rounded-2xl border border-token bg-[#111321]">
                    <Cover id={artist.cover} title={artist.name} sizes="230px" decorative className="aspect-square w-full" />
                    <h3 className="p-4 text-base font-semibold leading-tight">{artist.name}</h3>
                  </MusicLink>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </div>
  );
}
