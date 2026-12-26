"use client";
// The slider through the years with the most played records of each.
// Used by the page Travel through the years.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useKept } from "@/lib/motion/kept";
import Paint from "./Paint";
import Shelf, { useAddress, type Found } from "./Shelf";

type All = Record<string, Found>;

const LATER = 3000; // ms until the other years load
const CALM = 350; // ms between two page colours. Black and white years follow each other, and a quick drag would make the page flash

/** The value, but changing no more often than every so many ms. */
function useCalm<T>(value: T, pause: number): T {
  const [shown, setShown] = useState(value);
  const last = useRef(-pause);
  useEffect(() => {
    if (shown === value) return;
    const timer = setTimeout(
      () => {
        last.current = performance.now();
        setShown(value);
      },
      last.current + pause - performance.now(),
    );
    return () => clearTimeout(timer);
  }, [shown, value, pause]);
  return shown;
}

let all: Promise<All> | undefined;
function load() {
  all ??= fetch("/years.json", { priority: "low" }).then((r) =>
    r.ok ? r.json() : Promise.reject(new Error(String(r.status))),
  );
  all.catch(() => {
    all = undefined;
  });
  return all;
}

type Props = {
  /** The year in the address */
  asked: number | undefined;
  first: Found;
  years: number[];
  /** For each year the main colour of its most played record */
  lines: string[];
  children: ReactNode;
};

/** A slider through the years, and the most played records of each. */
export default function Years({ asked, first, years, lines, children }: Props) {
  const [from, to] = [years[0]!, years.at(-1)!];
  const [year, setYear] = useKept("year", asked ?? from);
  const [row, setRow] = useKept("row", { year, ...first });
  const [picked, setPicked] = useKept("open", "");
  const [chosen, setChosen] = useKept("chosen", asked !== undefined);
  const [failed, setFailed] = useState(false);
  const wanted = useRef(year);
  // The other years wait until the open cover is sharp, unless someone reaches for the slider before
  const prepare = () => void load().catch(() => undefined);
  useEffect(() => {
    const timer = setTimeout(prepare, LATER);
    return () => clearTimeout(timer);
  }, []);

  const go = (next: number) => {
    if (next < from || next > to || next === wanted.current) return;
    wanted.current = next;
    setYear(next);
    load().then(
      (found) => {
        if (wanted.current !== next) return;
        setFailed(false);
        setRow({ year: next, ...found[next]! });
        setPicked("");
        setChosen(true);
      },
      () => setFailed(true),
    );
  };

  // The arrow keys also work before anything has the focus
  const keys = useRef(go);
  useEffect(() => {
    keys.current = go;
  });
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!way || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !(e.target as Element).matches("body, main"))
        return;
      e.preventDefault();
      keys.current(wanted.current + way);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  useAddress(chosen ? `?year=${year}` : undefined);

  const open = picked || row.items[0]!.id;
  const page = useCalm(chosen || picked ? row.colours[open] : undefined, CALM);
  const part = 100 / lines.length;
  return (
    <>
      <Paint palette={page} />
      <div className="wrap travel" onPointerEnter={prepare} onFocus={prepare}>
        {children}
        <div className="year">
          <button
            type="button"
            className="turn"
            aria-label="Year before"
            disabled={year === from}
            onClick={() => go(year - 1)}
          >
            <Arrow back />
          </button>
          <p className="name" aria-hidden>
            {year}
          </p>
          <button
            type="button"
            className="turn"
            aria-label="Next year"
            disabled={year === to}
            onClick={() => go(year + 1)}
          >
            <Arrow />
          </button>
        </div>
        <input
          className="slide"
          type="range"
          aria-label="Year"
          min={from}
          max={to}
          value={year}
          onChange={(e) => go(Number(e.target.value))}
          style={
            {
              "--track": `linear-gradient(90deg, ${lines.map((c, i) => `${c} ${(i * part).toFixed(2)}% ${((i + 1) * part).toFixed(2)}%`).join(",")})`,
            } as CSSProperties
          }
        />
        <p className="ends">
          <span>{from}</span>
          <span role="status">{failed && "That didn’t work. Please try again."}</span>
          <span>{to}</span>
        </p>
      </div>
      <Shelf
        name={String(row.year)}
        items={row.items}
        colours={row.colours}
        on={open}
        onPick={setPicked}
        page={page}
        label={`Most played records of ${row.year}`}
      />
    </>
  );
}

function Arrow({ back }: { back?: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
      <path d={back ? "M15 4 7 12l8 8" : "m9 4 8 8-8 8"} />
    </svg>
  );
}
