// The record crate with the ways to explore.
// Next.js shows it at /explore.
import type { Metadata } from "next";
import Connect from "@/components/Connect";
import Crate, { type Sleeve } from "@/components/Crate";
import Examples from "@/components/Examples";
import Paint from "@/components/Paint";
import { Bars, Links, Wheel } from "@/components/SleeveArt";
import "./explore.css";
import { preview } from "@/lib/preview";

const title = "Explore";
const description = "Search covers by colour, travel through the years, or see which albums connect two people.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/explore" }, openGraph: preview({ title: `${title} — Back Cover`, description }) };

const SLEEVES: Sleeve[] = [
  { title: "How are they connected?", href: "#connect", colour: "#33335c", label: "#c8402f", art: <Links /> },
  { title: "Search by colour", text: "Pick a colour and see the covers that match it.", href: "/explore/colour", colour: "#653650", label: "#d38573", art: <Wheel /> },
  { title: "Travel through the years", text: "See the most played records of each year.", href: "/explore/years", colour: "#c8402f", label: "#33335c", art: <Bars /> },
];

export default function ExplorePage() {
  return (
    <>
      <Paint />
      <div className="wrap title"><h1 className="name">Explore</h1></div>
      <Crate sleeves={SLEEVES}>
        <div id="connect">
          <p>Pick two people or bands and see which albums connect them.</p>
          <Connect />
          <Examples />
        </div>
      </Crate>
    </>
  );
}
