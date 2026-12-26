"use client";
// A link to a person from the credits.
// Used by the album page and the record of the day.
import Link from "next/link";
import { useAhead } from "@/lib/ahead";
import { leave } from "@/lib/motion/leave";
import { opensHere, remember } from "./MusicLink";

/** A name in the credits. Leads to the other albums of that person. */
export default function PersonLink({ id, name, from }: { id: string; name: string; from: string }) {
  const href = `/person/${id}?from=${from}`;
  return (
    <Link {...useAhead(href)} href={href} prefetch={false} onClick={(e) => { remember(id, { title: name }); if (opensHere(e)) leave(null, href); }}>{name}</Link>
  );
}
