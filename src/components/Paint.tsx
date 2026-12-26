"use client";
// Gives the whole page the colours of a cover.
// Used by every page.
import { useEffect, useLayoutEffect, type ReactNode } from "react";
import { DARK, DAY, NIGHT, themeCss, themeOf, type Palette, type Palettes } from "@/lib/colours";
import { keepPalettes, usePalettes } from "@/lib/cover-colours";
import { recolour } from "@/lib/motion/wash";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Gives the whole page the colours of a cover, or the site's own, for as long as this is on the page. */
export default function Paint({ palette }: { palette?: Palette | null | undefined }) {
  const bg = palette?.length ? themeOf(palette).bg : undefined;
  useBeforePaint(() => {
    if (bg) return recolour(bg);
    const dark = matchMedia(DARK);
    const own = () => recolour(dark.matches ? NIGHT.bg : DAY.bg);
    own();
    dark.addEventListener("change", own);
    return () => dark.removeEventListener("change", own);
  }, [bg]);
  return (
    <>
      <style>{themeCss(palette)}</style>
      {bg ? <meta name="theme-color" content={bg} /> : (
        <>
          {/* Browsers take the first one that fits */}
          <meta name="theme-color" media={DARK} content={NIGHT.bg} />
          <meta name="theme-color" content={DAY.bg} />
        </>
      )}
    </>
  );
}

type Later = Promise<Palettes> | Promise<Palettes>[];

/** The colours we have, and again each time more of them arrive. */
export function useColours(now: Palettes, later: Later): Palettes {
  const all = usePalettes();
  useEffect(() => {
    keepPalettes(now, true);
    for (const some of [later].flat()) some.then((found) => keepPalettes(found), () => undefined);
  }, [now, later]);
  return { ...all, ...now };
}

export function WithColours({ now, later, children }: { now: Palettes; later: Later; children: (colours: Palettes) => ReactNode }) {
  return children(useColours(now, later));
}

/** Colours of one cover, now or as soon as we have them. */
export function LatePaint({ id, colours, later }: { id: string; colours: Palettes; later: Promise<Palettes> }) {
  return <WithColours now={colours} later={later}>{(all) => <Paint palette={all[id]} />}</WithColours>;
}
