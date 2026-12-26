"use client";
// What an album, artist or person looks like until everything is there.
// Used by these three pages.
import type { ReactNode } from "react";
import type { Palettes } from "@/lib/colours";
import Cover from "./Cover";
import Fitted from "./Fitted";
import { recall, type Glimpse } from "./MusicLink";
import Paint, { WithColours } from "./Paint";

type Props = {
  id: string; page: "artist" | "album" | "person"; known?: Glimpse | undefined; colours: Palettes; later: Promise<Palettes>; what: string;
  /** Shown in place of the waiting lines */
  instead?: ReactNode;
};

/** Shown while a page loads: name, cover and colours if we have them. Everything has the size it will have later, so nothing jumps. */
export default function Loading({ id, page, known, colours, later, what, instead }: Props) {
  const now = { ...known, ...recall(id) };
  const cover = now.cover ?? known?.cover;
  const wait = instead ?? <Lines count={page === "artist" ? 5 : 4}>{`Loading ${what}`}</Lines>;
  return (
    <div aria-busy={!instead}>
      <WithColours now={colours} later={later}>{(all) => <Paint palette={all[cover ?? ""]} />}</WithColours>
      <div className={`wrap hero ${page === "person" ? "small" : ""}`}>
        <div className="say">
          <h1 className="name"><Fitted>{now.title ?? "Loading"}</Fitted></h1>
          {page === "artist" && <><p className="facts" aria-hidden>&nbsp;</p><div className="about">{wait}</div><i className="button gap" aria-hidden /></>}
          {page === "album" && <><p className="by">{now.sub?.replace(/, \d{4}$/, "") ?? "\u00a0"}</p><p aria-hidden>&nbsp;</p><i className="button gap" aria-hidden /></>}
          {page === "person" && wait}
        </div>
        {(cover || page === "artist") && (
          <span className={`big ${page === "album" ? "" : "wide-only"}`}><Cover id={cover} title={cover ? now.title ?? "" : ""} sizes="(min-width:1240px) 560px, (min-width:820px) 45vw, 90vw" eager decorative /></span>
        )}
      </div>
      {page === "artist" && <><div className="stripes" aria-hidden><i className="blank" /></div><p className="wrap caption" aria-hidden>&nbsp;</p></>}
      {page === "album" && <section className="wrap part"><h2>Tracks</h2>{wait}</section>}
    </div>
  );
}

export function Lines({ children, count = 4 }: { children: string; count?: number }) {
  return (
    <div className="lines" role="status">
      <p>{children}</p>
      {Array.from({ length: count }, (_, i) => <i key={i} aria-hidden style={{ width: `${92 - ((i * 23) % 50)}%` }} />)}
    </div>
  );
}
