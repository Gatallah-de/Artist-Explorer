"use client";
import { Suspense, use, type ReactNode } from "react";
import { themeCss, themeOf, type Palette, type Palettes } from "@/lib/colours";

/** Gives the whole page the colours of a cover, for as long as this is on the page. */
export default function Paint({ palette }: { palette?: Palette | null | undefined }) {
  return (
    <>
      <style>{themeCss(palette)}</style>
      <meta name="theme-color" content={themeOf(palette).bg} />
    </>
  );
}

type Props = { now: Palettes; later?: Promise<Palettes> | undefined; children: (colours: Palettes) => ReactNode };

/** Draws with the colours we have, and again when the rest has arrived. */
export function WithColours({ now, later, children }: Props) {
  if (!later) return children(now);
  return <Suspense fallback={children(now)}><Later now={now} later={later}>{children}</Later></Suspense>;
}

function Later({ now, later, children }: Required<Props>) {
  return children({ ...now, ...use(later!) });
}

/** Colours of one cover, now or as soon as we have them. */
export function LatePaint({ id, colours, later }: { id: string; colours: Palettes; later: Promise<Palettes> }) {
  return <WithColours now={colours} later={later}>{(all) => <Paint palette={all[id]} />}</WithColours>;
}
