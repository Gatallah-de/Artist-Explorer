"use client";
import { useEffect, useRef, type ReactNode } from "react";
import type { Palettes } from "@/lib/colours";
import { useKept } from "@/lib/motion";
import { usePlayer } from "@/lib/player";
import Cover from "./Cover";
import MusicLink from "./MusicLink";
import Paint, { WithColours } from "./Paint";
import Record from "./Record";
import Stripes, { type Item } from "./Stripes";

type Props = { items: Item[]; first?: string | undefined; colours: Palettes; later: Promise<Palettes>; years: string; children: ReactNode };

/** Top of the artist page: text, the chosen cover, and all records as stripes. */
export default function ArtistRecords({ items, first, colours, later, years, children }: Props) {
  const [on, setOn] = useKept("open", items.find((r) => r.id === first)?.id ?? items.at(-1)?.id ?? "");
  const now = items.find((r) => r.id === on);

  // A song from the list below opens its record, so its vinyl can be seen turning
  const { song } = usePlayer();
  const heard = useRef(song?.id);
  useEffect(() => {
    if (song?.id === heard.current) return;
    heard.current = song?.id;
    if (song?.album && items.some((r) => r.id === song.album)) setOn(song.album);
  });
  return (
    <>
      <WithColours now={colours} later={later}>{(all) => <Paint palette={all[now?.id ?? ""]} />}</WithColours>
      <div className="wrap hero">
        <div className="say">{children}</div>
        {now && (
          <MusicLink kind="album" id={now.id} title={now.title} sub={now.sub} cover={now.id} className="big wide-only" label={`Open ${now.title}`}>
            <Record id={now.id}><Cover id={now.id} title={now.title} sizes="(min-width:1240px) 560px, (min-width:820px) 45vw, 90vw" eager decorative /></Record>
          </MusicLink>
        )}
      </div>
      {now && (
        <>
          <WithColours now={colours} later={later}>{(all) => <Stripes items={items} on={on} onPick={setOn} colours={all} label="Albums, oldest first" />}</WithColours>
          <p className="wrap caption"><b aria-live="polite">{now.title}, {now.sub?.split(", ").at(-1)}</b> <span>{years}</span></p>
        </>
      )}
    </>
  );
}
