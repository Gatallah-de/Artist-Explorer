"use client";
// The home page below the search: the record of the day, or the stripe someone opened.
// Used by the home page.
import { useRef } from "react";
import type { Palettes } from "@/lib/colours";
import { partsOf } from "@/lib/days";
import { useKept } from "@/lib/motion/kept";
import Cover from "./Cover";
import Fitted from "./Fitted";
import MusicLink from "./MusicLink";
import Paint from "./Paint";
import PersonLink from "./PersonLink";
import Record from "./Record";
import Stripes, { type Item } from "./Stripes";
import Surprise from "./Surprise";

type Day = Item & { tint: string | undefined; about?: { line: string; person: string } };
type Props = { day: Day; items: Item[]; colours: Palettes; children: React.ReactNode };

/** The record of the day, until someone opens one of the stripes. */
export default function HomeRecords({ day, items, colours, children }: Props) {
  const [picked, setPicked] = useKept("open", "");
  const shown = useRef<HTMLElement>(null);
  const open = items.find((r) => r.id === picked);
  const now = open ?? day;
  const link = { kind: "album" as const, id: now.id, title: now.title, sub: now.sub, cover: now.id };
  const tint = open ? undefined : day.tint;
  return (
    <>
      {/* The site's own colours until someone opens a stripe */}
      <Paint palette={colours[picked]} />
      <div className="wrap hero home">
        <div className="say">
          {children}
          <section ref={shown} tabIndex={-1} className="day" aria-label={open ? now.title : "Record of the day"}>
            {open ? <button type="button" className="text" onClick={() => { shown.current!.focus(); /* the button disappears */ setPicked(""); }}>Back to the record of the day</button> : <p className="today">Record of the day</p>}
            <MusicLink {...link} className="phone-only" tabIndex={-1} label={`Open ${now.title}`}><Cover id={now.id} title={now.title} sizes="104px" decorative tint={tint} /></MusicLink>
            <div>
              <h2 className="name"><Fitted>{now.title}</Fitted></h2>
              <p>{now.sub}</p>
            </div>
            {!open && day.about && <About {...day.about} from={day.id} />}
          </section>
          <p className="actions"><MusicLink {...link} className="button">Open album</MusicLink><Surprise /></p>
        </div>
        <MusicLink {...link} className="big wide-only" label={`Open ${now.title}`}><Record id={now.id}><Cover id={now.id} title={now.title} sizes="(min-width:1240px) 560px, 45vw" eager decorative sharp tint={tint} /></Record></MusicLink>
      </div>
      <Stripes items={items} on={open?.id ?? ""} onPick={setPicked} colours={colours} page={colours[picked]} label="Records to start with" sharp />
      <p className="wrap caption">Each stripe is a record in the colours of its cover. <span className="wide-only">Rest the mouse on one to open it.</span><span className="phone-only">Swipe along and tap one.</span></p>
    </>
  );
}

function About({ line, person, from }: { line: string; person: string; from: string }) {
  const { before, name, after } = partsOf(line);
  return <p className="heard-on">{before}<PersonLink id={person} name={name} from={from} />{after}</p>;
}
