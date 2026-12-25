"use client";
import { useState, type ReactNode } from "react";
import type { Palettes } from "@/lib/colours";
import Cover from "./Cover";
import MusicLink from "./MusicLink";
import Paint, { WithColours } from "./Paint";
import Stripes, { type Item } from "./Stripes";

type Props = { items: Item[]; first?: string | undefined; colours: Palettes; later: Promise<Palettes>; years: string; children: ReactNode };

/** Top of the artist page: text, the chosen cover, and all records as stripes. */
export default function ArtistRecords({ items, first, colours, later, years, children }: Props) {
  const [on, setOn] = useState(items.find((r) => r.id === first)?.id ?? items.at(-1)?.id ?? "");
  const now = items.find((r) => r.id === on);
  return (
    <>
      <WithColours now={colours} later={later}>{(all) => <Paint palette={all[now?.id ?? ""]} />}</WithColours>
      <div className="wrap hero">
        <div className="say">{children}</div>
        {now && (
          <MusicLink kind="album" id={now.id} title={now.title} sub={now.sub} cover={now.id} className="big wide-only" label={`Open ${now.title}`}>
            <Cover id={now.id} title={now.title} sizes="(min-width:1240px) 560px, 45vw" eager decorative />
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
