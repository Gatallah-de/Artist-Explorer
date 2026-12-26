// Turns what MusicBrainz says about a role into words people use.
// Used by the pages of albums and people, and by the server files about credits.

const PLAIN_ROLE: Record<string, string> = {
  membranophone: "drums", "drums (drum set)": "drums", "bass guitar": "bass", "electric bass guitar": "bass",
  "treble recorder / alto recorder": "alto recorder", "lead vocals": "vocals", "other vocals": "vocals", vocal: "vocals",
  instrument: "instruments", mix: "mixing", recording: "recording", engineer: "engineer", producer: "producer", "design/illustration": "design",
};
// Legal entries, dedications and samples
const NOT_A_CREDIT = new Set([
  "phonographic copyright", "copyright", "licensor", "licensee", "publishing", "published", "legal representation", "booking",
  "distributed", "manufactured", "pressed", "tribute", "dedicated to", "dedication", "named after", "commissioned", "previous attribution", "rights society",
  "samples from artist",
]);
const QUALIFIERS = new Set(["guest", "additional", "solo", "minor", "co", "executive", "associate", "assistant"]);

const plainRole = (role: string) => PLAIN_ROLE[role] ?? role;

/** What a MusicBrainz relationship says someone did. Empty if it isn't a credit. */
export function roleNames(rel: any): string[] {
  if (NOT_A_CREDIT.has(rel.type)) return [];
  const attributes: string[] = rel.attributes ?? [];
  if (rel.type === "instrument" || rel.type === "vocal") {
    const named = attributes.filter((a) => !QUALIFIERS.has(a));
    return (named.length ? named : [rel.type]).map(plainRole);
  }
  const prefix = attributes.filter((a) => a === "executive" || a === "assistant" || a === "co").join(" ");
  return [`${prefix} ${plainRole(rel.type)}`.trim()];
}

/** Roles for a short list: "guitar family" is guitar, and "guest" or "performer" only count if there is nothing better. */
export function shortRoles(roles: Iterable<string>): string[] {
  const all = [...new Set([...roles].map((r) => plainRole(r).replace(/ family$/, "")))];
  const real = all.filter((r) => !QUALIFIERS.has(r));
  const exact = real.filter((r) => r !== "performer" && r !== "instruments");
  return exact.length ? exact : real.length ? real.slice(0, 1) : all.length ? ["performer"] : [];
}

/** ["vocals", "guitar", "piano"] becomes "vocals, guitar and piano". */
export const joined = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0] ?? "");

/** What someone did, as a line of its own. At most six roles: some people play a dozen instruments on one album. */
export function didText(roles: string[]): string {
  const text = joined(roles.length > 7 ? [...roles.slice(0, 6), `${roles.length - 6} more`] : roles);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
