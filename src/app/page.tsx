// The home page: record of the day, search and the stripes of my albums.
// Next.js shows it at /. The visible part is in HomeRecords.
import HomeRecords from "@/components/HomeRecords";
import Search from "@/components/Search";
import { knownColours, tintOf } from "@/server/colours";
import { recordOfTheDay } from "@/server/days";
import { homeRecords } from "@/server/known";

// Made for every visit, so the record changes at midnight for everyone
export const dynamic = "force-dynamic";

export default function HomePage() {
  const records = homeRecords();
  const [id, title, artist, year, line, person] = recordOfTheDay();
  const day = { id, title, sub: `${artist}, ${year}`, tint: tintOf(id), ...(line && person ? { about: { line, person } } : {}) };
  return (
    <HomeRecords day={day} items={records} colours={knownColours(records.map((r) => r.id))}>
      <h1 className="line">See who played on an album, and where else you’ve heard them.</h1>
      <Search large />
    </HomeRecords>
  );
}
