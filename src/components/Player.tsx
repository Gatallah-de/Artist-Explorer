"use client";
// The card with Spotify's player at the edge of the screen.
// Used by the layout, so the song goes on between pages.
import { useEffect, useRef } from "react";
import { close, play, usePlayer } from "@/lib/player";

const STAYS = 5000; // ms the card stays after the end of a song

/** The card with Spotify's own player. It sits in the layout, so it plays on when the page changes. */
export default function Player() {
  const { song, status, ended, leaving } = usePlayer();
  const card = useRef<HTMLElement>(null);
  const from = useRef<HTMLElement | null>(null);
  const open = Boolean(song);

  useEffect(() => {
    if (!open) return;
    from.current = document.activeElement as HTMLElement | null;
    // The card takes up space now, so the button that was pressed moves out from under it
    from.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  // After the song the card leaves by itself, but not while someone is using it
  useEffect(() => {
    if (!ended) return;
    let timer: ReturnType<typeof setTimeout>;
    let clicked = false; // a click into Spotify's player also puts the focus there; only the keyboard counts
    const inUse = () => {
      const el = card.current;
      return !!el && ((matchMedia("(hover: hover)").matches && el.matches(":hover")) || (!clicked && el.contains(document.activeElement)));
    };
    const wait = () => { timer = setTimeout(() => (inUse() ? wait() : close()), STAYS); };
    const click = () => { clicked = !!card.current?.matches(":hover"); };
    if (card.current?.matches(":hover")) click();
    addEventListener("blur", click);
    wait();
    return () => { clearTimeout(timer); removeEventListener("blur", click); };
  }, [ended]);

  function shut() {
    close();
    // Back to where it was started, if that is still on the page
    (from.current?.isConnected && from.current !== document.body ? from.current : document.getElementById("main"))?.focus({ preventScroll: true });
  }

  const message = status === "loading" || status === "failed" || status === "silent";
  return (
    <>
      <p role="status" className="heard">{song && status === "ready" ? `${song.title} in the Spotify player at the end of the page` : ""}</p>
      {(song || leaving) && (
        <section ref={card} id="player" className="player" aria-label="Spotify player" tabIndex={-1} data-leaving={leaving || undefined} inert={leaving}>
          <button type="button" className="shut" onClick={shut} aria-label="Close the player">
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden><path d="M4 4l16 16M20 4L4 20" stroke="currentColor" strokeWidth="3.5" fill="none" /></svg>
          </button>
          <div className="stage" data-message={message || undefined}>
            {song && status === "loading" && <p>Loading Spotify</p>}
            {song && status === "failed" && (
              <p role="alert">Spotify didn’t load. Maybe something in your browser blocks it. <button type="button" className="text" onClick={() => play(song)}>Try again</button></p>
            )}
            {song && status === "silent" && <p role="alert">Spotify can’t play “{song.title}” here.</p>}
            <div id="spotify-host" hidden={status === "failed" || status === "silent"} />
          </div>
        </section>
      )}
    </>
  );
}

/** Jumps to the player with the keyboard; only there while it is open. */
export function SkipToPlayer() {
  return usePlayer().song ? <a href="#player" className="skip">Skip to player</a> : null;
}
