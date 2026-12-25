"use client";
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { themeCss, themeOf, type Palette, type Palettes } from "@/lib/colours";
import { keepPalettes, recolour, rememberedPalettes } from "@/lib/motion";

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

type Props = { now: Palettes; later?: Promise<Palettes> | undefined; children: (colours: Palettes) => ReactNode };

/** Draws with the colours we have, and again when the rest has arrived. */
export function WithColours({ now, later, children }: Props) {
  const [rest, setRest] = useState<Palettes>();
  const [before] = useState(rememberedPalettes);
  useEffect(() => {
    keepPalettes(now);
    let gone = false;
    later?.then((all) => {
      keepPalettes(all);
      if (!gone) setRest(all);
    }, () => undefined);
    return () => { gone = true; };
  }, [now, later]);
  // What we knew first stays, so a page never changes colour twice
  return children({ ...rest, ...before, ...now });
}

/** Colours of one cover, now or as soon as we have them. */
export function LatePaint({ id, colours, later }: { id: string; colours: Palettes; later: Promise<Palettes> }) {
  return <WithColours now={colours} later={later}>{(all) => <Paint palette={all[id]} />}</WithColours>;
}
