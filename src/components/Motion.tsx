"use client";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";
import { arrive, leaveBack } from "@/lib/motion";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Tells lib/motion when a page has changed. Comes after the page in the layout, so the page is ready by then. */
export default function Motion() {
  const path = usePathname();
  useBeforePaint(arrive, [path]);
  useEffect(() => {
    // Before Next hears about it, so the old page is still there
    const back = () => leaveBack();
    addEventListener("popstate", back, { capture: true });
    return () => removeEventListener("popstate", back, { capture: true });
  }, []);
  return null;
}
