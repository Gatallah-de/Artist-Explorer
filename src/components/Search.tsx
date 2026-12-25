"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { plain, type Kind } from "@/lib/ids";
import Cover from "./Cover";
import MusicLink, { remember } from "./MusicLink";

type Hit = { id: string; title: string; sub?: string; cover?: string };
type State = "idle" | "loading" | "done" | "busy";

const KINDS: [Kind, string][] = [["artist", "Artists"], ["album", "Albums"]];

export default function Search() {
  const router = useRouter();
  const uid = useId();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind>("artist");
  const [hits, setHits] = useState<Hit[]>([]);
  const [state, setState] = useState<State>("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [attempt, setAttempt] = useState(0);
  const term = q.trim();

  useEffect(() => {
    setActive(-1);
    if (term.length < 2) {
      setHits([]);
      setState("idle");
      return;
    }
    const control = new AbortController();
    const url = `/api/search?type=${kind}&q=${encodeURIComponent(term)}`;
    setState("loading");
    // Well-known names first, then everything MusicBrainz finds
    const quick = setTimeout(async () => {
      try {
        const { items } = await (await fetch(`${url}&known=1`, { signal: control.signal })).json();
        setHits((now) => (control.signal.aborted ? now : items));
      } catch {}
    }, 80);
    const full = setTimeout(async () => {
      try {
        const res = await fetch(url, { signal: control.signal });
        const { items } = await res.json();
        setHits(items);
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
  }, [term, kind, attempt]);

  const go = (hit: Hit) => {
    remember(hit.id, hit);
    setOpen(false);
    router.push(`/${kind}/${hit.id}`);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "Enter") {
      const hit = hits[Math.max(active, 0)];
      // While it is still searching, Enter only opens what was chosen or is an exact match
      if (hit && (active >= 0 || state !== "loading" || plain(hit.title) === plain(term))) go(hit);
      return;
    }
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !hits.length) return;
    e.preventDefault();
    setOpen(true);
    setActive((i) => (e.key === "ArrowDown" ? (i + 1) % hits.length : (i <= 0 ? hits.length : i) - 1));
  };

  const what = kind === "artist" ? "artist" : "album";
  const message =
    state === "loading" ? (hits.length ? "Looking for more" : "Searching")
    : state === "busy" ? "The search is busy right now."
    : state === "done" && !hits.length ? `No ${what} found for “${term}”.` : "";

  return (
    <div className="relative text-left" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={`Name of an ${what}`}
          aria-label={`Name of an ${what}`}
          role="combobox"
          aria-expanded={open && hits.length > 0}
          aria-controls={`${uid}-list`}
          aria-activedescendant={active >= 0 ? `${uid}-${active}` : undefined}
          autoComplete="off"
          className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-token bg-transparent px-4 text-base"
        />
        <div role="group" aria-label="Search for" className="flex gap-2">
          {KINDS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setHits([]); setOpen(true); }} className={`min-h-[44px] flex-1 rounded-xl border px-4 text-sm ${kind === k ? "border-current" : "border-token text-muted"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={open && term.length > 1 ? "absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-token bg-[#111321] shadow-lg" : "hidden"}>
        <ul id={`${uid}-list`} role="listbox" aria-label="Results">
          {hits.map((h, i) => (
            <li key={h.id} id={`${uid}-${i}`} role="option" aria-selected={i === active}>
              <MusicLink kind={kind} id={h.id} title={h.title} sub={h.sub} cover={h.cover} className={`flex items-center gap-3 px-3 py-2 hover:bg-white/5 ${i === active ? "bg-white/10" : ""}`}>
                {h.cover && <Cover id={h.cover} title="" sizes="44px" decorative className="h-11 w-11 shrink-0 rounded" />}
                <span className="min-w-0">
                  <span className="block truncate font-medium">{h.title}</span>
                  {h.sub && <span className="block truncate text-xs text-muted">{h.sub}</span>}
                </span>
              </MusicLink>
            </li>
          ))}
        </ul>
        <div role="status" className={message ? "flex items-center justify-between gap-3 px-3 py-3 text-sm text-muted" : ""}>
          {message}
          {state === "busy" && <button type="button" className="chip min-h-[44px] px-4" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}
        </div>
      </div>
    </div>
  );
}
