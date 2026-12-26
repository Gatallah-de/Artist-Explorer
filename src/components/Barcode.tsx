"use client";
// My albums as a barcode in the colours of their covers.
// Used by the page About.
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import MusicLink from "./MusicLink";

export type Bar = { id: string; title: string; sub: string; lines: [hex: string, width: number][] };

const GAP = 1.2; // between two lines, compared to the thinnest line

/** A barcode in which every album has two lines in the colours of its cover. Points at one, and its name is below. */
export default function Barcode({ bars, children }: { bars: Bar[]; children: string }) {
  const [on, setOn] = useState<string>();
  const [stop, setStop] = useState(bars[0]?.id); // Tab stops at one album, the arrow keys lead to the others
  const list = useRef<HTMLUListElement>(null);
  const touch = useRef(false);
  const now = bars.find((b) => b.id === on);

  const point = (e: PointerEvent) => {
    const id = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".bars li")?.dataset.id;
    if (id) setOn(id);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const at = bars.findIndex((b) => b.id === stop);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: bars.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    list.current!.querySelectorAll("a")[(to + bars.length) % bars.length]!.focus();
  };

  return (
    <div className="barcode">
      <ul
        ref={list} className="bars" aria-label={`${bars.length} albums, each in the colours of its cover`}
        onPointerDown={(e) => { touch.current = e.pointerType !== "mouse"; if (touch.current) point(e); }}
        onPointerMove={point}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setOn(undefined); }}
        // Lines are narrow for a finger, so a tap only names the album. The name below is the link.
        onClickCapture={(e) => { if (touch.current && e.detail) { e.preventDefault(); e.stopPropagation(); } }}
        onFocus={(e) => {
          const { id } = e.target.closest("li")!.dataset;
          setStop(id);
          if (e.target.matches(":focus-visible")) setOn(id);
        }}
        onBlur={(e) => { if (!touch.current && !e.currentTarget.contains(e.relatedTarget)) setOn(undefined); }}
        onKeyDown={onKeyDown}
      >
        {bars.map(({ id, title, sub, lines }) => (
          <li key={id} data-id={id} data-on={id === on || undefined} style={{ flexGrow: lines.reduce((sum, [, width]) => sum + width + GAP, 0) }}>
            <MusicLink kind="album" id={id} title={title} sub={sub} cover={id} label={`${title}, ${sub}`} tabIndex={id === stop ? 0 : -1}>
              {lines.map(([hex, width], i) => <i key={i} style={{ "--colour": hex, "--thick": width, "--gap": GAP } as CSSProperties} />)}
            </MusicLink>
          </li>
        ))}
      </ul>
      <p>{now ? <MusicLink kind="album" id={now.id} title={now.title} sub={now.sub} cover={now.id}><b>{now.title}</b>{now.sub}</MusicLink> : children}</p>
    </div>
  );
}
