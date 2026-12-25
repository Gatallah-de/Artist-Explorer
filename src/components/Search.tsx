"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { plain, type Kind } from "@/lib/ids";
import Cover from "./Cover";
import MusicLink, { remember } from "./MusicLink";

type Hit = { id: string; title: string; sub?: string; cover?: string };
type Result = { artists: Hit[]; albums: Hit[]; first: Kind };
type Row = Hit & { kind: Kind };
type State = "idle" | "loading" | "done" | "busy";

const EMPTY: Result = { artists: [], albums: [], first: "artist" };

export default function Search({ large = false }: { large?: boolean }) {
  const router = useRouter();
  const uid = useId();
  const [q, setQ] = useState("");
  const [result, setResult] = useState(EMPTY);
  const [state, setState] = useState<State>("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [attempt, setAttempt] = useState(0);
  const term = q.trim();

  useEffect(() => {
    setActive(-1);
    if (term.length < 2) {
      setResult(EMPTY);
      setState("idle");
      return;
    }
    const control = new AbortController();
    const url = `/api/search?q=${encodeURIComponent(term)}`;
    let complete = false;
    setState("loading");
    // Well-known names first, then everything MusicBrainz finds
    const quick = setTimeout(async () => {
      try {
        const known: Result = await (await fetch(`${url}&known=1`, { signal: control.signal })).json();
        if (!complete) setResult(known);
      } catch {}
    }, 80);
    const full = setTimeout(async () => {
      try {
        const res = await fetch(url, { signal: control.signal });
        const all: Result = await res.json();
        complete = true;
        setResult(all);
        setState(res.ok ? "done" : "busy");
      } catch {
        if (!control.signal.aborted) setState("busy");
      }
    }, 450);
    return () => {
      control.abort();
      clearTimeout(quick);
      clearTimeout(full);
    };
  }, [term, attempt]);

  const artists: Row[] = result.artists.map((h) => ({ ...h, kind: "artist" }));
  const albums: Row[] = result.albums.map((h) => ({ ...h, kind: "album" }));
  const groups = (result.first === "album" ? [["Albums", albums], ["Artists", artists]] : [["Artists", artists], ["Albums", albums]]) as [string, Row[]][];
  const rows = groups.flatMap(([, list]) => list);

  const go = (row: Row) => {
    remember(row.id, row);
    setOpen(false);
    router.push(`/${row.kind}/${row.id}`);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "Enter") {
      const row = rows[Math.max(active, 0)];
      // While it is still searching, Enter only opens what was chosen or is an exact match
      if (row && (active >= 0 || state !== "loading" || plain(row.title) === plain(term))) go(row);
      return;
    }
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !rows.length) return;
    e.preventDefault();
    setOpen(true);
    setActive((i) => (e.key === "ArrowDown" ? (i + 1) % rows.length : (i <= 0 ? rows.length : i) - 1));
  };

  const message =
    state === "loading" ? (rows.length ? "Looking for more" : "Searching")
    : state === "busy" ? "The search is busy right now."
    : state === "done" && !rows.length ? `Nothing found for “${term}”. Check the spelling, or try only the artist.` : "";

  return (
    <div className={`search ${large ? "large" : ""}`} role="search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <input
        type="search"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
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
        <div id={`${uid}-list`} role="listbox" aria-label="Results">
          {groups.map(([name, list]) => list.length > 0 && (
            <div key={name} role="group" aria-label={name}>
              <p className="kind" aria-hidden>{name}</p>
              {list.map((h) => {
                const i = rows.indexOf(h);
                return (
                  <div key={h.id} id={`${uid}-${i}`} role="option" aria-selected={i === active}>
                    <MusicLink kind={h.kind} id={h.id} title={h.title} sub={h.sub} cover={h.cover}>
                      {h.kind === "album" && <Cover id={h.cover} title="" sizes="44px" decorative />}
                      <span><b>{h.title}</b>{h.sub && <small>{h.sub}</small>}</span>
                    </MusicLink>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div role="status" className={message ? "message" : ""}>
          {message}
          {state === "busy" && <button type="button" className="button" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}
        </div>
      </div>
    </div>
  );
}
