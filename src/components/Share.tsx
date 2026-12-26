"use client";
// The button that shares or copies a link.
// Used by Favourites, Shelf and How are they connected.
import { useState } from "react";

/** Shares the address of this page or another one, or copies it where there is no share menu. */
export default function Share({ title, url: other }: { title: string; url?: () => string }) {
  const [told, setTold] = useState("");
  async function share() {
    const url = other?.() ?? location.href;
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) return void navigator.share({ title, url }).catch(() => undefined);
    setTold(await navigator.clipboard.writeText(url).then(() => "Link copied.", () => other ? "That didn’t work. Please try again." : "Copy the link from the address bar."));
  }
  return (
    <>
      <button type="button" className="button second" onClick={() => void share()}>Share</button>
      <span role="status">{told}</span>
    </>
  );
}
