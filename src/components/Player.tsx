"use client";
import { useEffect, useRef } from "react";
import { close, play, usePlayer } from "@/lib/player";

/** The bar at the bottom with Spotify's own player. It sits in the layout, so it plays on when the page changes. */
export default function Player() {
  const { song, status } = usePlayer();
  const from = useRef<HTMLElement | null>(null);
  const open = Boolean(song);

  useEffect(() => {
    if (!open) return;
    from.current = document.activeElement as HTMLElement | null;
    // The bar takes up space now, so the button that was pressed moves out from under it
    from.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  function shut() {
    close();
    // Back to where it was started, if that is still on the page
    (from.current?.isConnected && from.current !== document.body ? from.current : document.getElementById("main"))?.focus({ preventScroll: true });
  }

  return (
    <>
      <p role="status" className="heard">{song && status === "ready" ? `${song.title} in the Spotify player at the end of the page` : ""}</p>
      {song && (
        <section id="player" className="player" aria-label="Spotify player" tabIndex={-1}>
          <div className="stage">
            {status === "loading" && <p>Loading Spotify</p>}
            {status === "failed" && (
              <p role="alert">Spotify didn’t load. Maybe something in your browser blocks it. <button type="button" className="text" onClick={() => play(song)}>Try again</button></p>
            )}
            {status === "silent" && <p role="alert">Spotify can’t play “{song.title}” here.</p>}
            <div id="spotify-host" hidden={status === "failed" || status === "silent"} />
          </div>
          <button type="button" className="shut" onClick={shut} aria-label="Close the player">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.5" fill="none" /></svg>
          </button>
        </section>
      )}
    </>
  );
}

/** Jumps to the player with the keyboard; only there while it is open. */
export function SkipToPlayer() {
  return usePlayer().song ? <a href="#player" className="skip">Skip to player</a> : null;
}
