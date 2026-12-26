// A few pairs of names to start with.
// Used by the pages Explore and How are they connected.
import Link from "next/link";
import { connectedHref } from "@/lib/connect";

const PAIRS = [
  ["87c5dedd-371d-4a53-9f7f-80522fb7f3cb", "Björk", "d43d12a1-2dc9-4257-a2fd-0a3bb1081b86", "Johnny Cash"],
  ["5441c29d-3602-4898-b1a1-b77fa23b8e50", "David Bowie", "561d854a-6a28-4aa7-8c99-323e6ce46c2a", "Miles Davis"],
  ["f4abc0b5-3f7a-4eff-8f78-ac078dbce533", "Billie Eilish", "b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d", "The Beatles"],
] as const;

export default function Examples() {
  return (
    <section className="wrap part" aria-labelledby="examples-h">
      <h2 id="examples-h">Try one of these</h2>
      <ul className="names pairs">
        {PAIRS.map(([a, one, b, two]) => <li key={a}><Link href={connectedHref(a, b)} prefetch={false}>{one} and {two}</Link></li>)}
      </ul>
    </section>
  );
}
