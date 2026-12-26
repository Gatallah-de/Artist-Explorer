"use client";
// Starts the movement between two pages and loads the first pages in advance. Shows nothing itself.
// Used by the layout.
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";
import { ahead } from "@/lib/ahead";
import { arrive } from "@/lib/motion/arrive";
import { leaveBack } from "@/lib/motion/leave";

const warm = new Set<string>(); // kinds of pages whose code the browser already has

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Tells lib/motion/ when a page has changed. Comes after the page in the layout, so the page is ready by then. */
export default function Motion() {
  const path = usePathname();
  const router = useRouter();
  useBeforePaint(arrive, [path]);
  useEffect(() => {
    // Before Next hears about it, so the old page is still there
    const back = () => leaveBack();
    addEventListener("popstate", back, { capture: true });
    return () => removeEventListener("popstate", back, { capture: true });
  }, []);
  // The first album or artist would need an extra trip for the code of its page. One link of each kind fetches it early.
  useEffect(() => {
    const timer = setTimeout(() => {
      for (const kind of ["album", "artist"]) {
        const link = !warm.has(kind) && document.querySelector<HTMLAnchorElement>(`#main a[href^="/${kind}/"]`);
        if (link) void ahead(router, link.pathname + link.search).then((done) => { if (done) warm.add(kind); });
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [path, router]);
  return null;
}
