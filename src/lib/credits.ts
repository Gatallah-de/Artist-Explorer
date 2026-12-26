// Sorts the credits of an album and matches their track numbers with the list on the page.
// Used by the album page and server/people.ts.
import type { Credits } from "@/server/music";
import { plain } from "./ids";

/**
 * Turns the track numbers of the credits into those of the list on the page.
 * Same titles in the same order: the numbers fit. Otherwise a title has to appear exactly
 * once in both lists. Null means a number would be a guess.
 */
export function numberer(shown: string[], credited: string[]): (n: number) => number | null {
  const a = shown.map(plain);
  const b = credited.map(plain);
  if (a.length === b.length && a.every((t, i) => t === b[i])) return (n) => (n >= 1 && n <= a.length ? n : null);
  const once = (list: string[], t: string) => list.indexOf(t) === list.lastIndexOf(t);
  return (n) => {
    const title = b[n - 1];
    const at = title ? a.indexOf(title) : -1;
    return title && at >= 0 && once(a, title) && once(b, title) ? at + 1 : null;
  };
}

const VOICE = /\bvocals?$/;
const BACKING = /^(background|choir|spoken|backing) vocals$/;
const WRITING = /^(composer|lyricist|librettist|writer|translator)$/;
const STUDIO = /produc|engineer|mix|master|recording|editor|\baudio\b|sound$|balance|programming assistant|transfer/;
const DESIGN =
  /design|photograph|illustration|art direction|artwork|graphic|booklet|liner notes|creative direction|layout/;
const OTHER = /^(misc|miscellaneous support|artists and repertoire|compiler|management)$/;

/** 0 lead vocals, 1 plays or sings, 2 wrote it, 3 studio, 4 design, 5 the rest */
export function rank(role: string) {
  if (VOICE.test(role)) return BACKING.test(role) ? 1 : 0;
  if (WRITING.test(role)) return 2;
  if (DESIGN.test(role)) return 4;
  if (STUDIO.test(role)) return 3;
  if (OTHER.test(role)) return 5;
  return 1;
}

export type Line = { id: string; name: string; roles: string[]; tracks: number[] };

/** Band and singers first, then other musicians, writers, producers and engineers, design. */
export function creditLines(credits: Credits, shown: string[], band: Set<string>): Line[] {
  const number = numberer(shown, credits.titles);
  return credits.people
    .map((p) => {
      const roles = [...p.roles].sort((a, b) => rank(a.role) - rank(b.role));
      const all = [...new Set(p.roles.flatMap((r) => r.tracks))].map(number);
      // An incomplete list would be wrong too, so it's all numbers or none
      const tracks = all.includes(null) ? [] : (all as number[]).sort((a, b) => a - b);
      return {
        id: p.id,
        name: p.name,
        roles: roles.map((r) => r.role),
        tracks,
        order: band.has(p.id) ? -1 : rank(roles[0]?.role ?? ""),
      };
    })
    .sort((a, b) => a.order - b.order)
    .map(({ id, name, roles, tracks }) => ({ id, name, roles, tracks }));
}
