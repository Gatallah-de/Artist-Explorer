"use client";
// The vinyl that looks out of a sleeve and turns while its song plays.
// Used by the pages with a large cover and by Crate.
import { useEffect, useState, type ReactNode } from "react";
import { usePlayer } from "@/lib/player";

/** A cover with its vinyl inside. The vinyl comes out while a song from this album is in the player, and turns while it plays. */
export default function Record({ id, children }: { id: string; children: ReactNode }) {
  const { song, status, paused } = usePlayer();
  const mine = song?.album === id;
  const [out, setOut] = useState(false);
  const [needed, setNeeded] = useState(false);
  const [hidden, setHidden] = useState(false);

  if (mine && !needed) setNeeded(true);
  // While the next song loads it stays as it is
  const next = !mine || status === "failed" || status === "silent" ? false : status === "ready" ? true : out;
  if (next !== out) setOut(next);

  useEffect(() => {
    if (!needed) return;
    const look = () => setHidden(document.hidden);
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [needed]);

  return (
    <span className="record" data-out={out || undefined} data-turning={(out && !paused && !hidden) || undefined}>
      {needed && <span className="vinyl" aria-hidden><Disc /></span>}
      <span className="jacket">{children}</span>
    </span>
  );
}

/** Drawn, with a label in the colours of the page: those of the cover. */
export function Disc() {
  return (
    <svg viewBox="0 0 200 200">
      <circle cx="100" cy="100" r="99" fill="#141414" stroke="#fff" strokeOpacity=".28" />
      <g fill="none" stroke="#fff" strokeOpacity=".09">
        {[92, 86, 80, 74, 68, 62, 56, 50].map((r) => <circle key={r} cx="100" cy="100" r={r} />)}
      </g>
      {/* Light on the grooves; it turns along, so the movement shows */}
      <g fill="#fff" fillOpacity=".09">
        <path d="M100 100 L70 7 A97 97 0 0 1 108 3 Z" />
        <path d="M100 100 L130 193 A97 97 0 0 1 92 197 Z" />
      </g>
      <circle cx="100" cy="100" r="40" style={{ fill: "var(--bg)" }} />
      <path d="M60 100 A40 40 0 0 1 140 100 Z" style={{ fill: "var(--hi)" }} />
      <g style={{ stroke: "var(--ink)" }} strokeWidth="2.5" strokeLinecap="round"><path d="M80 116 H120 M86 124 H114" /></g>
      <circle cx="100" cy="100" r="4" fill="#141414" stroke="#fff" strokeOpacity=".5" />
    </svg>
  );
}
