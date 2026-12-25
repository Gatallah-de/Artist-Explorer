import type { Metadata } from "next";
import Connect from "@/components/Connect";
import Examples from "@/components/Examples";
import Paint from "@/components/Paint";

export const metadata: Metadata = { title: "Explore", description: "Pick two people or bands and see which albums connect them.", alternates: { canonical: "/explore" } };

export default function ExplorePage() {
  return (
    <>
      <Paint />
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
