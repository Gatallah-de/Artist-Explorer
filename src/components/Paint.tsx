"use client";
import { useEffect, useLayoutEffect, type ReactNode } from "react";
import { themeCss, themeOf, type Palette, type Palettes } from "@/lib/colours";
import { keepPalettes, recolour, usePalettes } from "@/lib/motion";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Gives the whole page the colours of a cover, for as long as this is on the page. */
export default function Paint({ palette }: { palette?: Palette | null | undefined }) {
  const { bg } = themeOf(palette);
  useBeforePaint(() => recolour(bg), [bg]);
  return (
    <>
      <style>{themeCss(palette)}</style>
      <meta name="theme-color" content={bg} />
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
