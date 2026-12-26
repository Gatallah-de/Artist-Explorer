// Travel through the years. Finds the first year on the server, the rest happens in Years.
// Next.js shows it at /explore/years.
import type { Metadata } from "next";
import Years from "@/components/Years";
import { preview } from "@/lib/preview";
import { tintOf } from "@/server/colours";
import { recordsOf, YEARS } from "@/server/shelves";
import "../pick.css";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const title = "Travel through the years";
const description = `The most played records of each year, from ${YEARS[0]} to today.`;
const LINES = YEARS.map((year) => tintOf(recordsOf(year).items[0]!.id)!);

const yearOf = async ({ searchParams }: Props) => {
  const year = Number((await searchParams).year);
  return YEARS.includes(year) ? year : undefined;
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const year = await yearOf(props);
  const cover = year ? recordsOf(year).items[0]!.id : undefined;
  return { title, description, alternates: { canonical: "/explore/years" }, openGraph: preview({ title: year ? `The most played records of ${year}` : title, description }, cover) };
}

export default async function YearsPage(props: Props) {
  const year = await yearOf(props);
  return (
    <Years key={year} asked={year} first={recordsOf(year ?? YEARS[0]!)} years={YEARS} lines={LINES}>
      <div>
        <h1 className="line">{title}</h1>
        <p>Drag the slider or use the arrow keys to see the most played records of each year.</p>
      </div>
    </Years>
  );
}
