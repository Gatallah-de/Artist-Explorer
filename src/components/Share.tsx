"use client";
import { useState } from "react";

/** Shares the address of this page, or copies it where there is no share menu. */
export default function Share({ title }: { title: string }) {
  const [told, setTold] = useState("");
  async function share() {
    const url = location.href;
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) return void navigator.share({ title, url }).catch(() => undefined);
    setTold(await navigator.clipboard.writeText(url).then(() => "Link copied.", () => "Copy the link from the address bar."));
  }
  return (
    <>
      <button type="button" className="button second" onClick={() => void share()}>Share</button>
      <span role="status">{told}</span>
    </>
  );
}
