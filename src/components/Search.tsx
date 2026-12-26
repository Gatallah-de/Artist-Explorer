"use client";
// The search field with suggestions, for mouse and keyboard.
// Used by the header and the home page.
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ahead } from "@/lib/ahead";
import { answer, best, matches, unpack, type Hit, type Result, type Row as Known } from "@/lib/find";
import { plain, type Kind } from "@/lib/ids";
import { leave } from "@/lib/motion/leave";
import Cover from "./Cover";
import MusicLink, { remember } from "./MusicLink";

type Row = Hit & { kind: Kind };
type State = "idle" | "loading" | "done" | "busy";

const EMPTY: Result = { artists: [], albums: [], first: "artist" };

// The best-known names, about 165 KB. Loaded when someone first clicks into the search.
let names: Promise<void> | undefined;
let index: Record<Kind, Known[]> | undefined;
const loadNames = () =>
  (names ??= fetch("/find.json")
    .then((r) => r.json())
    .then((p) => {
      index = unpack(p);
    })
    .catch(() => {
      names = undefined;
    }));

function lookUp(term: string): Result {
  if (!index || term.length < 2) return EMPTY;
  const list = (kind: Kind) => best(kind, term, matches(index![kind], term), (c) => c.people ?? 0);
  return answer(list("artist"), list("album"));
}
const size = (r: Result) => r.artists.length + r.albums.length;

const toRows = (r: Result): [string, Row[]][] => {
  const artists: [string, Row[]] = ["Artists", r.artists.map((h) => ({ ...h, kind: "artist" }))];
  const albums: [string, Row[]] = ["Albums", r.albums.map((h) => ({ ...h, kind: "album" }))];
  return r.first === "album" ? [albums, artists] : [artists, albums];
};

export default function Search({ large = false }: { large?: boolean }) {
  const router = useRouter();
  const uid = useId();
  const [q, setQ] = useState("");
  const [known, setKnown] = useState(EMPTY); // from the list in the browser, at once
  const [found, setFound] = useState(EMPTY); // from the server
  const list = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [attempt, setAttempt] = useState(0);
  const term = q.trim();

  const type = (value: string) => {
    setQ(value);
    setOpen(true);
    if (value.trim() === term) return;
    setKnown(lookUp(value.trim()));
    setFound(EMPTY);
    setActive(-1);
    setState(value.trim().length < 2 ? "idle" : "loading");
  };

  useEffect(() => {
    if (term.length < 2) return;
    const control = new AbortController();
    let answered = false;
    // Typed before the names were there. Too late if there are already results on the screen.
    if (!index)
      void loadNames().then(() => {
        if (!answered && !control.signal.aborted) setKnown(lookUp(term));
      });
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: control.signal });
        const all: Result = await res.json();
        answered = true;
        setFound(all);
        setState(res.ok ? "done" : "busy");
      } catch {
        if (!control.signal.aborted) setState("busy");
      }
    }, 350);
    return () => {
      control.abort();
      clearTimeout(timer);
    };
  }, [term, attempt]);

  // Results from the server go below, so nothing moves under the finger
  const groups = toRows(size(known) ? known : found);
  if (size(known)) {
    const there = new Set(groups.flatMap(([, rows]) => rows.map((r) => r.id)));
    groups.push([
      "More",
      toRows(found)
        .flatMap(([, rows]) => rows)
        .filter((r) => !there.has(r.id)),
    ]);
  }
  const rows = groups.flatMap(([, list]) => list);

  const go = (row: Row, i: number) => {
    const href = `/${row.kind}/${row.id}`;
    remember(row.id, row);
    leave(list.current?.querySelectorAll("[role=option]")[i], href);
    setOpen(false);
    router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "Enter") {
      const at = Math.max(active, 0);
      const row = rows[at];
      // While it is still searching, Enter only opens what was chosen or is an exact match
      if (row && (active >= 0 || state !== "loading" || plain(row.title) === plain(term))) go(row, at);
      return;
    }
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !rows.length) return;
    e.preventDefault();
    setOpen(true);
    const next = e.key === "ArrowDown" ? (active + 1) % rows.length : (active <= 0 ? rows.length : active) - 1;
    setActive(next);
    void ahead(router, `/${rows[next]!.kind}/${rows[next]!.id}`);
  };

  const message =
    state === "loading"
      ? rows.length
        ? "Looking for more"
        : "Searching"
      : state === "busy"
        ? "The search is busy right now."
        : state === "done" && !rows.length
          ? `Nothing found for “${term}”. Check the spelling, or try only the artist.`
          : "";

  return (
    <div
      className={`search ${large ? "large" : ""}`}
      role="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <input
        type="search"
        value={q}
        onChange={(e) => type(e.target.value)}
        onFocus={() => {
          setOpen(true);
          void loadNames();
        }}
        onKeyDown={onKeyDown}
        placeholder="Artist or album"
        aria-label="Artist or album"
        role="combobox"
        aria-expanded={open && rows.length > 0}
        aria-controls={`${uid}-list`}
        aria-activedescendant={active >= 0 ? `${uid}-${active}` : undefined}
        autoComplete="off"
      />
      <div className="hits" hidden={!open || term.length < 2}>
        <div ref={list} id={`${uid}-list`} role="listbox" aria-label="Results">
          {groups.map(
            ([name, list]) =>
              list.length > 0 && (
                <div key={name} role="group" aria-label={name}>
                  <p className="kind" aria-hidden>
                    {name}
                  </p>
                  {list.map((h) => {
                    const i = rows.indexOf(h);
                    return (
                      <div key={h.id} id={`${uid}-${i}`} role="option" aria-selected={i === active}>
                        <MusicLink kind={h.kind} id={h.id} title={h.title} sub={h.sub} cover={h.cover}>
                          {h.kind === "album" && <Cover id={h.cover} title="" sizes="44px" decorative />}
                          <span>
                            <b>{h.title}</b>
                            {h.sub && <small>{h.sub}</small>}
                          </span>
                        </MusicLink>
                      </div>
                    );
                  })}
                </div>
              ),
          )}
        </div>
        <div role="status" className={message ? "message" : ""}>
          {message}
          {state === "busy" && (
            <button
              type="button"
              className="button"
              onClick={() => {
                setState("loading");
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
