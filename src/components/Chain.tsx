// The way between two names, step by step.
// Used by the page How are they connected.
import Link from "next/link";
import { contrast, inkOn, themeOf, type Palettes } from "@/lib/colours";
import type { Step } from "@/server/connections";
import Cover from "./Cover";
import MusicLink from "./MusicLink";

/** Person, shared album, next person. Each step comes a moment after the one before. */
export default function Chain({ steps, colours, page }: { steps: Step[]; colours: Palettes; /** Background of the page */ page: string }) {
  return (
    <ol className="chain">
      {steps.map((s, n) => {
        const when = { "--n": n } as React.CSSProperties;
        if (s.kind === "name") return (
          <li key={n} className="wrap who" style={when}>
            {s.band ? <MusicLink kind="artist" id={s.id} title={s.name}>{s.name}</MusicLink> : <Link href={`/person/${s.id}`} prefetch={false}>{s.name}</Link>}
            {s.of && <span>{s.of}</span>}
          </li>
        );
        const palette = colours[s.id];
        const theme = themeOf(palette);
        // It has to stand out from the page
        const bg = [theme.bg, theme.two, theme.hi].find((c) => contrast(c, page) >= 1.3) ?? theme.hi;
        return (
          <li key={n} className="shared" style={palette ? { ...when, background: bg, color: inkOn(bg) } : when}>
            <div className="wrap">
              <MusicLink kind="album" id={s.id} title={s.title} sub={s.sub} cover={s.id} label={`Open ${s.title}`}>
                <Cover id={s.id} title={s.title} sizes="(min-width:821px) 200px, 112px" eager={n < 4} decorative tint={palette ? theme.bg : undefined} />
              </MusicLink>
              <div>
                <p className="line"><MusicLink kind="album" id={s.id} title={s.title} sub={s.sub} cover={s.id}>{s.title}</MusicLink></p>
                <p>{s.sub}</p>
                <dl>{s.did.map((d) => <div key={d.name}><dt>{d.name}</dt><dd>{d.what}</dd></div>)}</dl>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
