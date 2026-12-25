export type Kind = "artist" | "album";

/** MusicBrainz IDs: artists for /artist, release groups for /album. */
export const isMbid = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

/** Links and favourites from before 2027 use Spotify IDs. */
export const isSpotifyId = (s: string) => /^[0-9A-Za-z]{22}$/.test(s);

/** Lower case, no accents, no punctuation: for comparing titles and names. */
export const plain = (s: string) =>
  s.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
