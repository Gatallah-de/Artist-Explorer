import HomeRecords from "@/components/HomeRecords";
import Search from "@/components/Search";
import { knownColours } from "@/server/colours";
import { homeRecords } from "@/server/known";

export default function HomePage() {
  const records = homeRecords();
  return (
    <HomeRecords items={records} colours={knownColours(records.map((r) => r.id))}>
      <h1 className="line">See who played on an album, and where else you’ve heard them.</h1>
      <Search large />
    </HomeRecords>
  );
}
