// Search by colour. Finds the first records on the server, the rest happens in ColourSearch.
// Next.js shows it at /explore/colour.
import type { Metadata } from "next";
import ColourSearch from "@/components/ColourSearch";
import { hexFrom } from "@/lib/oklch";
import { preview } from "@/lib/preview";
import { closest, spectrum } from "@/server/shelves";
import "../pick.css";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const title = "Search by colour";
const description = "Pick a colour and see the covers that match it.";

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const hex = hexFrom((await searchParams).c);
  const cover = hex ? closest(hex).items[0]!.id : undefined;
  return { title, description, alternates: { canonical: "/explore/colour" }, openGraph: preview({ title, description }, cover) };
}

export default async function ColourPage({ searchParams }: Props) {
  const hex = hexFrom((await searchParams).c);
  return (
    <ColourSearch key={hex} colour={hex} first={hex ? closest(hex) : spectrum()}>
      <h1 className="name">{title}</h1>
      <p>{description}</p>
    </ColourSearch>
  );
}
