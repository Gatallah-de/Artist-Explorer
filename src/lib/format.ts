// Lengths and dates as people write them.
// Used by the album page and TrackRow.

/** 143000 becomes "2:23". Empty if the length is unknown. */
export function clock(ms?: number) {
  if (!ms) return "";
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "2005-07-04" becomes "4 July 2005"; "2005" stays "2005". */
export function longDate(date?: string) {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  if (!m) return String(y);
  return new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "long", ...(d ? { day: "numeric" } : {}), timeZone: "UTC" }).format(Date.UTC(y!, m - 1, d || 1));
}
