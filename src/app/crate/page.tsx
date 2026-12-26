import type { Metadata } from "next";
import SharedCrate from "@/components/SharedCrate";

export const metadata: Metadata = { title: "A record crate", description: "Favourites someone shared on Back Cover.", robots: { index: false } };

export default function CratePage() {
  return <SharedCrate />;
}
