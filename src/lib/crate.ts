// Packs favourites into a link and reads them again.
// Used by Favourites and SharedCrate.
import type { Favorite } from "./favorites";
import { isMbid } from "./ids";

/**
 * Up to 30 favourites in the part of a link after the #, which browsers never send to a server.
 * Bytes: the version, then for each one its flags, its ID, the length of its title, the title,
 * and the ID of its cover if that isn't the ID itself. All of it as base64 that is safe in a link.
 */
export const MOST = 30;
const VERSION = 1;
const [ARTIST, COVER] = [1, 2]; // flags: it is an artist, a cover follows
const LONGEST = 60; // letters of a title, so the link stays short enough to paste into a chat

/** The latest favourites that can be shared. */
export const shareable = (all: Favorite[]) => all.filter((f) => isMbid(f.id)).slice(-MOST);

const bytesOf = (id: string) =>
  id
    .replaceAll("-", "")
    .match(/../g)!
    .map((pair) => parseInt(pair, 16));
const idOf = (bytes: Uint8Array) =>
  [...bytes]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
function shorten(title: string) {
  const letters = [...title];
  if (letters.length <= LONGEST) return title;
  return `${letters.slice(0, LONGEST - 1).join("").trimEnd()}…`;
}

export function pack(all: Favorite[]): string {
  const bytes = shareable(all).flatMap(({ kind, id, title, cover }) => {
    const name = new TextEncoder().encode(shorten(title));
    const other = cover && cover !== id && isMbid(cover) ? cover : undefined;
    return [
      (kind === "artist" ? ARTIST : 0) | (other ? COVER : 0),
      ...bytesOf(id),
      name.length,
      ...name,
      ...(other ? bytesOf(other) : []),
    ];
  });
  return btoa(String.fromCharCode(VERSION, ...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** Null if the link is broken or was cut off. */
export function unpack(text: string): Favorite[] | null {
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    let at = 1;
    const take = (count: number) => {
      if (at + count > bytes.length) throw new Error("cut off");
      return bytes.subarray(at, (at += count));
    };
    const found = new Map<string, Favorite>();
    while (at < bytes.length && found.size < MOST) {
      const flags = take(1)[0]!;
      const id = idOf(take(16));
      const title = new TextDecoder("utf-8", { fatal: true }).decode(take(take(1)[0]!));
      const kind = flags & ARTIST ? "artist" : "album";
      const cover = flags & COVER ? idOf(take(16)) : kind === "album" ? id : undefined;
      found.set(id, { kind, id, title, ...(cover ? { cover } : {}) });
    }
    return bytes[0] === VERSION && found.size ? [...found.values()] : null;
  } catch {
    return null;
  }
}
