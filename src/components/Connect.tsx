"use client";
// Two fields for two names, with suggestions while typing.
// Used by the pages Explore and How are they connected.
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { connectedHref } from "@/lib/connect";
import type { Hit } from "@/lib/find";
import { leave } from "@/lib/motion/leave";

export type Name = { id: string; name: string };

const answers = new Map<string, Promise<Hit[]>>();
/** Undefined if the server didn't answer. */
async function look(term: string): Promise<Hit[] | undefined> {
  const q = term.trim().toLowerCase();
  if (q.length < 2) return [];
  if (!answers.has(q))
    answers.set(
      q,
      fetch(`/api/people?q=${encodeURIComponent(q)}`).then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(String(r.status))),
      ),
    );
  return answers.get(q)!.catch(() => {
    answers.delete(q);
    return undefined;
  });
}

type Field = { text: string; id?: string | undefined };

/** Two names, and the way between them opens. */
export default function Connect({ from, to }: { from?: Name | undefined; to?: Name | undefined }) {
  const router = useRouter();
  const [waiting, start] = useTransition();
  const [a, setA] = useState<Field>({ text: from?.name ?? "", id: from?.id });
  const [b, setB] = useState<Field>({ text: to?.name ?? "", id: to?.id });
  const [problem, setProblem] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const focus = (n: number) => form.current?.querySelectorAll("input")[n]?.focus();

  const open = (x: string, y: string) => {
    setProblem("");
    const href = connectedHref(x, y);
    leave(null, href);
    start(() => router.push(href, { scroll: false }));
  };

  /** Chosen from the list: go on to the other field, or open the way if both are there. */
  const chosen = (n: 0 | 1, hit: Hit) => {
    const field = { text: hit.title, id: hit.id };
    (n ? setB : setA)(field);
    const other = n ? a : b;
    if (other.id) open(n ? other.id : hit.id, n ? hit.id : other.id);
    else focus(n ? 0 : 1);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setProblem("");
    const ids: string[] = [];
    for (const [n, field] of [a, b].entries()) {
      if (!field.text.trim()) {
        focus(n);
        return setProblem("Please enter two names.");
      }
      const hits = field.id ? undefined : await look(field.text);
      const id = field.id ?? hits?.[0]?.id;
      if (!id) {
        focus(n);
        return setProblem(hits ? `“${field.text.trim()}” isn’t in our list.` : "That didn’t work. Please try again.");
      }
      if (hits?.[0]) (n ? setB : setA)({ text: hits[0].title, id });
      ids.push(id);
    }
    open(ids[0]!, ids[1]!);
  }

  async function surprise() {
    setProblem("");
    const two = await fetch("/api/people/random")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (two) open(two.from, two.to);
    else setProblem("That didn’t work. Please try again.");
  }

  return (
    <form ref={form} className="connect" onSubmit={(e) => void submit(e)} aria-label="Connect two names">
      <NameField label="Person or band" field={a} onText={(text) => setA({ text })} onPick={(hit) => chosen(0, hit)} />
      <NameField
        label="Another person or band"
        field={b}
        onText={(text) => setB({ text })}
        onPick={(hit) => chosen(1, hit)}
      />
      <div className="actions">
        <button type="submit" className="button">
          Connect them
        </button>
        <button type="button" className="button second" onClick={() => void surprise()}>
          Surprise me
        </button>
      </div>
      <p role="status" className="told">
        {problem || (waiting ? "Looking for a way" : "")}
      </p>
    </form>
  );
}

function NameField({
  label,
  field,
  onText,
  onPick,
}: {
  label: string;
  field: Field;
  onText: (text: string) => void;
  onPick: (hit: Hit) => void;
}) {
  const uid = useId();
  const [hits, setHits] = useState<Hit[]>([]);
  const [none, setNone] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const term = field.id ? "" : field.text.trim();

  useEffect(() => {
    let old = false;
    const timer = setTimeout(
      async () => {
        const found = await look(term);
        if (old) return;
        setHits(found ?? []);
        setActive(-1);
        setNone(found && !found.length && term.length > 1 ? term : "");
      },
      term ? 120 : 0,
    );
    return () => {
      old = true;
      clearTimeout(timer);
    };
  }, [term]);

  const shown = open && term.length > 1 && (hits.length > 0 || Boolean(none));
  const pick = (hit: Hit) => {
    setOpen(false);
    onPick(hit);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "Enter" && shown && hits[active]) {
      e.preventDefault();
      return pick(hits[active]);
    }
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !hits.length) return;
    e.preventDefault();
    setOpen(true);
    setActive(e.key === "ArrowDown" ? (active + 1) % hits.length : (active <= 0 ? hits.length : active) - 1);
  };

  return (
    <div
      className="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <input
        type="search"
        value={field.text}
        placeholder={label}
        aria-label={label}
        autoComplete="off"
        role="combobox"
        aria-expanded={shown && hits.length > 0}
        aria-controls={`${uid}-list`}
        aria-activedescendant={shown && active >= 0 ? `${uid}-${active}` : undefined}
        onChange={(e) => {
          onText(e.target.value);
          setOpen(true);
        }}
        onFocus={(e) => {
          setOpen(true);
          e.target.select();
        }}
        onKeyDown={onKeyDown}
      />
      <div className="hits" hidden={!shown}>
        <div id={`${uid}-list`} role="listbox" aria-label={label}>
          {hits.map((h, i) => (
            // The mouse must not take the focus away from the field before the click
            <div
              key={h.id}
              id={`${uid}-${i}`}
              role="option"
              aria-selected={i === active}
              className="pick"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(h)}
            >
              <b>{h.title}</b>
              <small>{h.sub}</small>
            </div>
          ))}
        </div>
        <div role="status" className={none ? "message" : ""}>
          {none && `“${none}” isn’t in our list.`}
        </div>
      </div>
    </div>
  );
}
