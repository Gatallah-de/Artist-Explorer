"use client";
import { useState } from "react";
import type { Palettes } from "@/lib/colours";
import Cover from "./Cover";
import MusicLink from "./MusicLink";
import Paint from "./Paint";
import Stripes, { type Item } from "./Stripes";

type Props = { items: Item[]; colours: Palettes; children: React.ReactNode };

export default function HomeRecords({ items, colours, children }: Props) {
  const [on, setOn] = useState(items[0]!.id);
  const now = items.find((r) => r.id === on)!;
  const link = { kind: "album" as const, id: now.id, title: now.title, sub: now.sub, cover: now.id };
  return (
    <>
      <Paint palette={colours[now.id]} />
      <div className="wrap hero">
        <div className="say">
          {children}
          <h2 className="name">{now.title}</h2>
          <p>{now.sub}</p>
          <MusicLink {...link} className="button">Open album</MusicLink>
        </div>
        <MusicLink {...link} className="big wide-only" label={`Open ${now.title}`}><Cover id={now.id} title={now.title} sizes="(min-width:1240px) 560px, 45vw" eager decorative /></MusicLink>
      </div>
      <Stripes items={items} on={on} onPick={setOn} colours={colours} label="Records to start with" />
      <p className="wrap caption">Each stripe is a record in the colours of its cover. <span className="wide-only">Rest the mouse on one to open it.</span><span className="phone-only">Swipe along and tap one.</span></p>
    </>
  );
}
