"use client";
import Link from "next/link";
import { remember } from "./MusicLink";

/** A name in the credits. Leads to the other albums of that person. */
export default function PersonLink({ id, name, from }: { id: string; name: string; from: string }) {
  return <Link href={`/person/${id}?from=${from}`} prefetch={false} onClick={() => remember(id, { title: name })}>{name}</Link>;
}
