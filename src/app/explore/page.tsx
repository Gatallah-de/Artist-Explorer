import type { Metadata } from "next";
import Connect from "@/components/Connect";
import Crate, { type Sleeve } from "@/components/Crate";
import Examples from "@/components/Examples";
import Paint from "@/components/Paint";
import { Bars, Links, Wheel } from "@/components/SleeveArt";
import "./explore.css";

export const metadata: Metadata = { title: "Explore", description: "Pick two people or bands and see which albums connect them.", alternates: { canonical: "/explore" } };

/** Only sleeves whose page is `there` are shown. */
const SLEEVES: (Sleeve & { there: boolean })[] = [
  { there: true, title: "How are they connected?", href: "#connect", colour: "#33335c", label: "#c8402f", art: <Links /> },
  { there: false, title: "Search by colour", text: "Pick a colour and see the covers that match it.", href: "/explore/colour", colour: "#653650", label: "#d38573", art: <Wheel /> },
  { there: false, title: "Travel through the years", text: "Pick a year and see which albums came out.", href: "/explore/years", colour: "#c8402f", label: "#33335c", art: <Bars /> },
];

export default function ExplorePage() {
  const sleeves = SLEEVES.flatMap(({ there, ...sleeve }) => (there ? [sleeve] : []));
  return (
    <>
      <Paint />
      <div className="wrap title"><h1 className="name">Explore</h1></div>
      <Crate sleeves={sleeves}>
        <div id="connect">
          <p>Pick two people or bands and see which albums connect them.</p>
          <Connect />
          <Examples />
        </div>
      </Crate>
    </>
  );
}
