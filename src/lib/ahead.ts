"use client";
// Loads a page before someone opens it, but only if that costs no other service anything.
// Used by the links, the search, Surprise and Motion.
import { useRouter } from "next/navigation";
import { useMemo, useRef } from "react";

const REST = 80; // ms the mouse has to rest on a link
const asked = new Map<string, number>();
const AGAIN = 4 * 60_000; // Next keeps a page it loaded in advance for five minutes

type Router = ReturnType<typeof useRouter>;

/**
 * Loads a page in advance, but only if our server has everything for it in its cache.
 * /api/ready checks that without asking MusicBrainz or anyone else.
 */
export async function ahead(router: Router, href: string) {
  const [, kind, id] = new URL(href, location.href).pathname.split("/");
  if (!id || (asked.get(href) ?? 0) > Date.now() - AGAIN || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return false;
  asked.set(href, Date.now());
  const { ready } = await fetch(`/api/ready?kind=${kind}&id=${id}`).then((r) => r.json()).catch(() => ({}));
  // Not in the cache yet: ask again on the next hover
  if (!ready) {
    asked.delete(href);
    return false;
  }
  router.prefetch(href, { kind: "full" } as Parameters<Router["prefetch"]>[1]);
  return true;
}

/** Handlers for a link: on touch right away, with the mouse after a short rest. */
export function useAhead(href: string) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return useMemo(() => ({
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void ahead(router, href), REST);
    },
    onPointerLeave: () => clearTimeout(timer.current),
    onTouchStart: () => void ahead(router, href),
  }), [router, href]);
}
