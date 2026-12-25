"use client";
import Link from "next/link";
import { Suspense, use } from "react";
import { play, usePlayer } from "@/lib/player";

export type Playable = Promise<(string[] | null)[]>;

/** Play button of a track, or nothing if Spotify doesn't have it. */
export default function PlayButton({ ids, at, title }: { ids: Playable; at: number; title: string }) {
  return <Suspense><Button ids={ids} at={at} title={title} /></Suspense>;
}

function Button({ ids, at, title }: { ids: Playable; at: number; title: string }) {
  const versions = use(ids)[at];
  const { song, status, paused, silent } = usePlayer();
  const id = versions?.[0];
  if (!id || (silent.has(id) && song?.id !== id)) return null;
  const playing = song?.id === id && status === "ready" && !paused;
  return (
    <button type="button" className="play" aria-label={`${playing ? "Pause" : "Play"} ${title}`} data-on={song?.id === id || undefined} onClick={() => play({ id, title, versions: versions! })}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="currentColor">{playing ? <path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z" /> : <path d="M7 3.5v17l14-8.5z" />}</svg>
    </button>
  );
}

/** Said before the first click. Keeps its place while we don't know yet, so nothing jumps. */
export function PlayNote({ ids, songs }: { ids: Playable; songs?: number }) {
  return <Suspense fallback={<Note hidden />}><Told ids={ids} songs={songs} /></Suspense>;
}

/** `songs`: how many the album has, to say when only some of them play. */
function Told({ ids, songs }: { ids: Playable; songs?: number | undefined }) {
  const found = use(ids); // empty if the lookup failed: then we don't know and say nothing
  const { silent } = usePlayer();
  const count = found.filter((v) => v && !silent.has(v[0]!)).length;
  const few = songs && found.length > 0 && count < songs;
  return (
    <div className="told">
      {few && <p className="tell">{count === 0 ? "None of these songs can be played here." : `${count} of ${songs} songs can be played here.`}</p>}
      {(count > 0 || !few) && <Note hidden={count === 0} />}
    </div>
  );
}

const Note = ({ hidden }: { hidden: boolean }) => (
  <p className="tell" style={hidden ? { visibility: "hidden" } : undefined}>Playing a song loads Spotify, which sets cookies. <Link href="/privacy">Privacy</Link></p>
);
