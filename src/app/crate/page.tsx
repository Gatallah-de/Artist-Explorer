// A crate of records someone shared. The list is in the link after the #, so the server never sees it.
// Next.js shows it at /crate. The visible part is in SharedCrate.
import type { Metadata } from "next";
import SharedCrate from "@/components/SharedCrate";
import { preview } from "@/lib/preview";

const title = "A record crate";
const description = "Someone shared their favourite records with you.";
export const metadata: Metadata = { title, description, robots: { index: false }, openGraph: preview({ title, description }) };

export default function CratePage() {
  return <SharedCrate />;
}
