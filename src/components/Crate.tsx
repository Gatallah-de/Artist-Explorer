"use client";
// The record crate with sleeves that come up.
// Used by the page Explore.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent, PointerEvent, ReactNode } from "react";
import { Disc } from "./Record";

export type Sleeve = {
  title: string;
  /** What is at the end of its link, if the front of the crate doesn't say it */
  text?: string;
  href: string;
  colour: string;
  label: string;
  art: ReactNode;
};

const REST = 90; // ms the mouse has to rest on a sleeve, so that passing by doesn't raise all of them
const LEAVE = 200;
const SWIPED = 140; // ms without scrolling until the sleeve in the middle comes up

// Other records in the crate: only their edges show. Colour, place from left to right, height compared to a sleeve
const OTHERS = [
  ["#a04b52", 1, 0.27],
  ["#355673", 0.9, 0.34],
  ["#dcd4dc", 0.02, 0.25],
  ["#bca786", 0.76, 0.3],
  ["#275b72", 0.1, 0.33],
  ["#b2b0a9", 0.62, 0.25],
  ["#d17d3c", 0.24, 0.29],
  ["#75a7ab", 0.4, 0.35],
] as const;

/** A record crate. A sleeve comes up when the mouse rests on it, with the focus, or with a tap; the next tap opens its link. */
export default function Crate({ sleeves, children }: { sleeves: Sleeve[]; children: ReactNode }) {
  const [up, setUp] = useState<string>();
  const timer = useRef<number>(undefined);
  const touch = useRef(false);
  const row = useRef<HTMLDivElement>(null);
  const soon = (wait: number, title?: string) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setUp(title), wait);
  };
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setUp(undefined);
    };
    addEventListener("keydown", escape);
    return () => {
      removeEventListener("keydown", escape);
      window.clearTimeout(timer.current);
    };
  }, []);

  const mouse = (wait: number, title?: string) => (e: PointerEvent) => {
    if (e.pointerType === "mouse") soon(wait, title);
  };

  function click(e: MouseEvent, { title, href }: Sleeve) {
    if (touch.current && e.detail && up !== title) {
      e.preventDefault();
      return setUp(title);
    }
    if (!href.startsWith("#")) return;
    // On this page: go on to its first field
    const field = document.querySelector<HTMLElement>(`${href} input`);
    if (!field) return;
    e.preventDefault();
    field.focus();
  }

  function swiped() {
    const { left, width } = row.current!.getBoundingClientRect();
    const far = (el: Element) => {
      const box = el.getBoundingClientRect();
      return Math.abs(box.left + box.width / 2 - left - width / 2);
    };
    const all = [...row.current!.querySelectorAll<HTMLElement>(".slot")];
    soon(SWIPED, all.reduce((a, b) => (far(b) < far(a) ? b : a)).dataset.title);
  }

  return (
    <div
      className="wrap crate"
      style={{ "--n": sleeves.length } as CSSProperties}
      onPointerDownCapture={(e) => {
        touch.current = e.pointerType !== "mouse";
      }}
    >
      <div className="inside">
        <div
          ref={row}
          className="row"
          onScroll={() => {
            if (touch.current) swiped();
          }}
        >
          {OTHERS.map(([colour, x, height]) => (
            <i key={colour} className="other" style={{ "--c": colour, "--x": x, "--h": height } as CSSProperties} />
          ))}
          <ul className="slots">
            {sleeves.map((sleeve) => {
              const { title, text, href, colour, label, art } = sleeve;
              return (
                <li
                  key={title}
                  className="slot"
                  data-title={title}
                  data-up={up === title || undefined}
                  style={{ "--c": colour, "--label": label } as CSSProperties}
                  onPointerEnter={mouse(REST, title)}
                  onPointerLeave={mouse(LEAVE)}
                  onFocus={(e) => {
                    if (e.target.matches(":focus-visible")) setUp(title);
                  }}
                  onBlur={() => {
                    if (!touch.current) setUp(undefined);
                  }}
                >
                  <div className="lift">
                    <div className="disc" aria-hidden>
                      <Disc />
                    </div>
                    <div className="card">
                      <h2>
                        <Link href={href} onClick={(e) => click(e, sleeve)}>
                          {title}
                        </Link>
                      </h2>
                      <div className="art" aria-hidden>
                        {art}
                      </div>
                      {text && <p>{text}</p>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="boards">
        <div className="rim" aria-hidden>
          <i />
        </div>
        <div className="board">{children}</div>
      </div>
    </div>
  );
}
