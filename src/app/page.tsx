import HomeRecords from "@/components/HomeRecords";
import Search from "@/components/Search";
import { knownColours } from "@/server/colours";
import { homeRecords } from "@/server/known";

// Static. Always opens with Heaven or Las Vegas; the others are in a new order every day
export const revalidate = 86400;

const OPENER = "12fab6b9-4eaf-33b0-963e-cae03ac332fe";

export default function HomePage() {
  const rest = homeRecords();
  const first = rest.splice(rest.findIndex((r) => r.id === OPENER), 1);
  // eslint-disable-next-line react-hooks/purity -- runs once a day, on the server
  const records = [...first, ...rest.sort(() => Math.random() - 0.5)];
  return (
    <HomeRecords items={records} colours={knownColours(records.map((r) => r.id))}>
      <h1 className="line">See who played on an album, and where else you’ve heard them.</h1>
      <Search large />
    </HomeRecords>
  );
}
