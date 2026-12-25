import type { Metadata } from "next";
import Connect from "@/components/Connect";
import Examples from "@/components/Examples";
import Paint from "@/components/Paint";
import { knownColours } from "@/server/colours";

export const metadata: Metadata = { title: "Explore", description: "Pick two people or bands and see which albums connect them.", alternates: { canonical: "/explore" } };

const COLOURS = "12fab6b9-4eaf-33b0-963e-cae03ac332fe"; // Heaven or Las Vegas

export default function ExplorePage() {
  return (
    <>
      <Paint palette={knownColours([COLOURS])[COLOURS]} />
      <div className="wrap ask">
        <h1 className="name">Explore</h1>
        <h2>How are they connected?</h2>
        <p className="bio">Pick two people or bands and see which albums connect them.</p>
        <Connect />
      </div>
      <Examples />
    </>
  );
}
