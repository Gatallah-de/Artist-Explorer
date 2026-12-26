"use client";
// A grid of album covers with their titles.
// Used by the pages of artists and people.
import { useEffect, useRef } from "react";
import { useKept } from "@/lib/motion/kept";
import Cover from "./Cover";
import MusicLink from "./MusicLink";

type Album = { id: string; title: string; sub: string; year?: number | undefined; plays?: number | undefined; /** Shown instead of the year */ line?: string; /** What someone did on it */ did?: string; /** Main colour of the cover */ tint?: string | undefined };
const START = 12;

/** Albums: the most played first, or the newest. They come oldest first, or `sorted` with the best first. */
export default function AlbumGrid({ title, albums, sorted: best = false }: { title: string; albums: Album[]; sorted?: boolean }) {
  const counted = albums.length > 1 && (best || albums.some((a) => a.plays));
  const [by, setBy] = useKept<"plays" | "year">("sort", counted ? "plays" : "year");
  const [all, setAll] = useKept("all", false);
  const list = useRef<HTMLUListElement>(null);
  const newest = best ? [...albums].sort((a, b) => (b.year ?? 0) - (a.year ?? 0)) : [...albums].reverse();
  const sorted = by === "plays" ? (best ? albums : newest.sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0))) : newest;

  // The button disappears, so the keyboard goes on with the first new album
  const pressed = useRef(false);
  useEffect(() => {
    if (all && pressed.current) list.current?.children[START]?.querySelector("a")?.focus({ preventScroll: true });
  }, [all]);

  return (
    <section aria-labelledby="albums-h">
      <div className="head">
        <h2 id="albums-h">{title}</h2>
        {counted && (
          <div role="group" aria-label="Sort by" className="switch">
            <button type="button" aria-pressed={by === "plays"} onClick={() => setBy("plays")}>Most played</button>
            <button type="button" aria-pressed={by === "year"} onClick={() => setBy("year")}>Year</button>
          </div>
        )}
      </div>
      <ul ref={list} className="covers">
        {(all ? sorted : sorted.slice(0, START)).map((a) => (
          <li key={a.id}>
            <MusicLink kind="album" id={a.id} title={a.title} sub={a.sub} cover={a.id}>
              <Cover id={a.id} title={a.title} sizes="(min-width:820px) 190px, 45vw" decorative tint={a.tint} />
              <b>{a.title}</b>
              <small>{a.line ?? a.year}</small>
              {a.did && <small className="did">{a.did}</small>}
            </MusicLink>
          </li>
        ))}
      </ul>
      {!all && albums.length > START && <button type="button" className="button more" onClick={() => { pressed.current = true; setAll(true); }}>Show all {albums.length}</button>}
    </section>
  );
}
