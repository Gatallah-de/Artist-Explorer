"use client";
import type { Palettes } from "@/lib/colours";
import { useKept } from "@/lib/motion";
import Cover from "./Cover";
import Fitted from "./Fitted";
import MusicLink from "./MusicLink";
import Paint from "./Paint";
import Record from "./Record";
import Stripes, { type Item } from "./Stripes";
import Surprise from "./Surprise";

type Props = { items: Item[]; colours: Palettes; children: React.ReactNode };

export default function HomeRecords({ items, colours, children }: Props) {
  const [picked, setPicked] = useKept("open", "");
  const now = items.find((r) => r.id === picked) ?? items[0]!;
  const link = { kind: "album" as const, id: now.id, title: now.title, sub: now.sub, cover: now.id };
  return (
    <>
      {/* The site's own colours until someone opens a record */}
      <Paint palette={colours[picked]} />
      <div className="wrap hero home">
        <div className="say">
          {children}
          <h2 className="name"><Fitted>{now.title}</Fitted></h2>
          <p>{now.sub}</p>
          <p className="actions"><MusicLink {...link} className="button">Open album</MusicLink><Surprise /></p>
        </div>
        <MusicLink {...link} className="big wide-only" label={`Open ${now.title}`}><Record id={now.id}><Cover id={now.id} title={now.title} sizes="(min-width:1240px) 560px, 45vw" eager decorative sharp /></Record></MusicLink>
      </div>
      <Stripes items={items} on={now.id} onPick={setPicked} colours={colours} page={colours[picked]} label="Records to start with" sharp />
      <p className="wrap caption">Each stripe is a record in the colours of its cover. <span className="wide-only">Rest the mouse on one to open it.</span><span className="phone-only">Swipe along and tap one.</span></p>
    </>
  );
}
