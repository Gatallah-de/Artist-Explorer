// What people see at an address that leads nowhere.
// Next.js shows it when a page calls notFound().
import type { Metadata } from "next";
import Link from "next/link";
import Paint from "@/components/Paint";

export const metadata: Metadata = { title: "Nothing found" };

export default function NotFound() {
  return (
    <div className="wrap plain">
      <Paint />
      <h1 className="name">Nothing found</h1>
      <p>There is no artist or album at this address. Try the search at the top.</p>
      <Link href="/" className="button">Go to the home page</Link>
    </div>
  );
}
