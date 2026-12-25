import HomeRecords from "@/components/HomeRecords";
import Search from "@/components/Search";
import { knownColours } from "@/server/colours";
import { homeRecords } from "@/server/known";

// Static, in a new order every day
export const revalidate = 86400;

export default function HomePage() {
  const records = homeRecords().sort(() => Math.random() - 0.5);
  return (
    <HomeRecords items={records} colours={knownColours(records.map((r) => r.id))}>
      <h1 className="line">Look up an artist or album and see who played on it.</h1>
      <Search large />
    </HomeRecords>
  );
}
