"use client";
import { useSyncExternalStore } from "react";

/** `versions` are Spotify IDs, best first; `id` is the first of them. */
export type Song = { id: string; title: string; versions: string[]; /** Album it is on, if we know it */ album?: string | undefined };
/** failed: Spotify didn't load. silent: it did, but can't play this song. `silent` songs lose their button. */
type State = { song: Song | null; status: "loading" | "ready" | "failed" | "silent"; paused: boolean; silent: Set<string> };

/** What we use of Spotify's iFrame API: developer.spotify.com/documentation/embeds */
type Controller = {
  loadUri(uri: string): void;
  play(): void;
  togglePlay(): void;
  destroy(): void;
  addListener(event: string, run: (e: { data: { isPaused: boolean; position: number; duration: number } }) => void): void;
};
type Api = { createController(el: HTMLElement, options: object, done: (c: Controller) => void): void };

const OFF: State = { song: null, status: "loading", paused: true, silent: new Set() };
const WAIT = 8000;
let state = OFF;
let api: Promise<Api> | undefined;
let controller: Controller | undefined;
let version = 0;
let loaded = "";
let everReady = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let visit = 0; // goes up when the player closes, so late answers are ignored
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((run) => run());
}

/** How far the current song is, from 0 to 1, as Spotify reports it about once a second. */
let progress = 0;
const followers = new Set<(progress: number) => void>();
function setProgress(next: number) {
  progress = next;
  followers.forEach((run) => run(next));
}
export function followProgress(run: (progress: number) => void) {
  run(progress);
  followers.add(run);
  return () => void followers.delete(run);
}

export const usePlayer = () =>
  useSyncExternalStore((run) => { listeners.add(run); return () => void listeners.delete(run); }, () => state, () => OFF);

/** The first and only place that contacts Spotify. Runs only after someone pressed play. */
function loadApi(): Promise<Api> {
  return (api ??= new Promise<Api>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      script.remove();
      api = undefined;
      reject(new Error("Spotify didn't load"));
    };
    const timer = setTimeout(fail, WAIT);
    (window as any).onSpotifyIframeApiReady = (found: Api) => { clearTimeout(timer); resolve(found); };
    script.src = "https://open.spotify.com/embed/iframe-api/v1";
    script.async = true;
    script.onerror = () => { clearTimeout(timer); fail(); };
    document.body.append(script);
  }));
}

const uri = (id: string) => `spotify:track:${id}`;

/** Starts a song, or pauses and resumes it if it's the current one. */
export function play(song: Song) {
  if (state.song?.id === song.id && state.status === "ready") return controller?.togglePlay();
  const loading = state.song && state.status === "loading" && !controller;
  version = 0;
  setProgress(0);
  set({ song, status: "loading", paused: true });
  if (controller) load();
  else if (!loading) void open();
}

/** Loads the current version of the song into the open player. */
function load() {
  loaded = state.song!.versions[version]!;
  controller!.loadUri(uri(loaded));
  controller!.play();
  watch();
}

/** Spotify says nothing at all about songs that are locked in a country, so silence counts as "can't play". */
function watch() {
  clearTimeout(timer);
  timer = setTimeout(nextVersion, everReady ? 4000 : 7000);
}

function nextVersion() {
  clearTimeout(timer);
  const { song } = state;
  if (!song) return;
  if (!controller) return fail("failed");
  if (++version < song.versions.length) return load();
  fail("silent");
}

function fail(status: "failed" | "silent") {
  const silent = status === "silent" ? new Set(state.silent).add(state.song!.id) : state.silent;
  drop();
  set({ status, silent });
}

async function open() {
  const mine = ++visit;
  everReady = false;
  try {
    const found = await loadApi();
    const host = document.getElementById("spotify-host");
    if (mine !== visit || !host || !state.song) return;
    const el = host.appendChild(document.createElement("div")); // Spotify replaces it with its player
    loaded = state.song.versions[0]!;
    found.createController(el, { uri: uri(loaded), width: "100%", height: 80 }, (c) => {
      if (mine !== visit) return c.destroy();
      controller = c;
      host.querySelector("iframe")?.setAttribute("title", "Spotify player");
      c.addListener("ready", () => {
        if (mine !== visit) return;
        clearTimeout(timer);
        if (!everReady) {
          everReady = true;
          // Someone may have picked another song in the meantime
          if (state.song!.versions[version] !== loaded) return load();
          c.play();
        }
        set({ status: "ready" });
      });
      c.addListener("error", () => { if (mine === visit) nextVersion(); });
      c.addListener("playback_update", (e) => {
        if (mine !== visit) return;
        // A loaded song without a length is still on its way
        if (state.status === "ready" && e.data.duration > 0) setProgress(Math.min(1, e.data.position / e.data.duration));
        if (e.data.isPaused !== state.paused) set({ paused: e.data.isPaused });
      });
    });
    watch();
  } catch {
    if (mine === visit) fail("failed");
  }
}

function drop() {
  visit++;
  clearTimeout(timer);
  try {
    controller?.destroy();
  } catch {}
  controller = undefined;
  document.getElementById("spotify-host")?.replaceChildren();
}

export function close() {
  drop();
  set({ song: null, status: "loading", paused: true });
}
