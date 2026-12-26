"use client";
// Search by colour: asks for the closest records and gives the page the chosen colour.
// Used by the page Search by colour.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useKept } from "@/lib/motion/kept";
import { roughly } from "@/lib/oklch";
import ColourField from "./ColourField";
import Paint from "./Paint";
import Shelf, { useAddress, type Found } from "./Shelf";

const PAUSE = 100; // ms between two steps while someone drags

const answers = new Map<string, Promise<Found>>();
function look(colour: string) {
  let answer = answers.get(colour);
  if (!answer) {
    answer = fetch(`/api/colour?c=${colour.slice(1)}`).then((r) =>
      r.ok ? r.json() : Promise.reject(new Error(String(r.status))),
    );
    answer.catch(() => answers.delete(colour));
    answers.set(colour, answer);
  }
  return answer;
}

/** A colour, and the records whose covers have the most of it. `first` is what the page starts with. */
export default function ColourSearch({
  colour,
  first,
  children,
}: {
  colour: string | undefined;
  first: Found;
  children: ReactNode;
}) {
  const [hex, setHex] = useKept("colour", colour);
  const [row, setRow] = useKept("row", { name: colour ? roughly(colour) : "", ...first });
  const [picked, setPicked] = useKept("open", "");
  const [failed, setFailed] = useState(false);

  const next = useRef<string>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const asked = useRef({ last: 0, shown: 0 });
  useEffect(() => () => clearTimeout(timer.current), []);

  function step() {
    const now = next.current;
    timer.current = undefined;
    if (!now) return;
    next.current = undefined;
    timer.current = setTimeout(step, PAUSE);
    setHex(now);
    const name = roughly(now);
    const n = ++asked.current.last;
    look(name).then(
      (found) => {
        if (n < asked.current.shown) return; // a later one was faster
        asked.current.shown = n;
        setFailed(false);
        setRow({ name, ...found });
        setPicked("");
      },
      () => {
        if (n === asked.current.last) setFailed(true);
      },
    );
  }

  useAddress(hex && `?c=${hex.slice(1)}`);

  // The chosen colour stays when a record opens. Before there is one, the record brings its own
  const page = hex ? [[hex, 100] as [string, number]] : row.colours[picked];
  return (
    <>
      <Paint palette={page} />
      <div className="wrap pick">
        <div className="say">
          {children}
          <p role="status">{failed && "That didn’t work. Please try again."}</p>
        </div>
        <ColourField
          first={hex}
          onPick={(now) => {
            next.current = now;
            if (!timer.current) step();
          }}
        />
      </div>
      <Shelf
        name={row.name}
        items={row.items}
        colours={row.colours}
        on={picked}
        onPick={setPicked}
        page={page}
        label={hex ? "Records in this colour" : "Records in all colours"}
      />
    </>
  );
}
