"use client";
import { useEffect, useRef, useState } from "react";
import Cover from "./Cover";
import MusicLink from "./MusicLink";

type Album = { id: string; title: string; sub: string; year?: number | undefined; plays?: number | undefined };
const START = 12;

/** Albums of an artist: the most played first, or the newest. `albums` come oldest first. */
export default function AlbumGrid({ title, albums }: { title: string; albums: Album[] }) {
  const counted = albums.length > 1 && albums.some((a) => a.plays);
  const [by, setBy] = useState<"plays" | "year">(counted ? "plays" : "year");
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const newest = [...albums].reverse();
  const sorted = by === "plays" ? newest.sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0)) : newest;

  // The button disappears, so the keyboard goes on with the first new album
  useEffect(() => {
    if (all) list.current?.children[START]?.querySelector("a")?.focus({ preventScroll: true });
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
              <Cover id={a.id} title={a.title} sizes="(min-width:820px) 190px, 45vw" decorative />
              <b>{a.title}</b>
              <small>{a.year}</small>
            </MusicLink>
          </li>
        ))}
      </ul>
      {!all && albums.length > START && <button type="button" className="button more" onClick={() => setAll(true)}>Show all {albums.length}</button>}
    </section>
  );
}
