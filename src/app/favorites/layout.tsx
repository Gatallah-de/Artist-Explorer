// Title and link preview for the favourites, because their page runs in the browser and can't have any itself.
// Next.js puts the page Favourites into it.
import type { Metadata } from "next";
import { preview } from "@/lib/preview";

const title = "Favourites";
const description = "The records and artists you saved. They stay in your browser.";
export const metadata: Metadata = { title, description, robots: { index: false }, openGraph: preview({ title: `${title} — Back Cover`, description }) };

export default function FavoritesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
