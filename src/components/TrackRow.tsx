// One song in a list, with a line as long as the song.
// Used by the pages of albums and artists.
import type { CSSProperties, ReactNode } from "react";
import { clock } from "@/lib/format";

type Props = { n: number; title: string; sub?: string | undefined; ms?: number | undefined; longest: number; children?: ReactNode };

/** A track with a thin line under its title that shows how long it is. */
export default function TrackRow({ n, title, sub, ms, longest, children }: Props) {
  return (
    <li style={{ "--long": `${ms ? Math.max(1, (ms / longest) * 100).toFixed(1) : 0}%` } as CSSProperties}>
      <span className="n">{n}</span>
      <span className="t">{title}{sub && <small>{sub}</small>}</span>
      <span className="ms">{clock(ms)}</span>
      <span className="p">{children}</span>
    </li>
  );
}
