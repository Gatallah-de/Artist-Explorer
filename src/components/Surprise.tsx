"use client";
// The button that opens a random album.
// Used by the home page.
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ahead } from "@/lib/ahead";
import { leave } from "@/lib/motion/leave";
import { fetchPicture } from "@/lib/pictures";
import { remember } from "./MusicLink";

type Pick = { id: string; title: string; sub: string };
const LAST = "ae:surprise";

function last() {
  try {
    return sessionStorage.getItem(LAST) ?? "";
  } catch {
    return "";
  }
}

/** Opens a random album from the ready-made list. */
export default function Surprise() {
  const router = useRouter();
  const next = useRef<Promise<Pick | null>>(undefined);
  const [failed, setFailed] = useState(false);
  const pick = () => (next.current ??= fetch(`/api/surprise?not=${last()}`).then((r) => (r.ok ? r.json() : null)).catch(() => null));

  async function go() {
    const album = await pick();
    next.current = undefined;
    setFailed(!album);
    if (!album) return;
    try {
      sessionStorage.setItem(LAST, album.id);
    } catch {}
    // A moment for the cover, but no longer
    await Promise.race([fetchPicture(album.id, 320), new Promise((go) => setTimeout(go, 150))]);
    remember(album.id, { title: album.title, sub: album.sub, cover: album.id });
    leave(null, `/album/${album.id}`);
    router.push(`/album/${album.id}`);
  }
  // Chosen when the mouse gets here, so the click opens it without waiting
  const prepare = () => void pick().then((album) => {
    if (!album) return;
    void fetchPicture(album.id, 320);
    void ahead(router, `/album/${album.id}`);
  });

  return (
    <>
      <button type="button" className="button second" onPointerEnter={prepare} onFocus={prepare} onClick={() => void go()}>Surprise me</button>
      <span role="status">{failed && "That didn’t work. Please try again."}</span>
    </>
  );
}
