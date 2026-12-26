"use client";
// The field where people pick a colour, with mouse, finger or keyboard.
// Used by ColourSearch.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { strongest, toHex, toOklch, toRgb, type Oklch } from "@/lib/oklch";

/** Hue 0 to 360, lightness and strength 0 to 100. */
type Spot = { hue: number; light: number; strength: number };

// One name for every 30 degrees
const NAMES = ["pink", "red", "orange", "yellow", "yellow-green", "green", "turquoise", "light blue", "blue", "violet", "purple", "magenta"];
const nameOf = (hue: number) => NAMES[Math.round(hue / 30) % 12];
const [ACROSS, DOWN] = [72, 36]; // the field is drawn this small and scaled up
const START: Spot = { hue: 200, light: 60, strength: 80 };

const colourOf = ({ hue: h, light, strength }: Spot) => {
  const l = light / 100;
  return { l, c: (strongest(l, h) * strength) / 100, h };
};
function spotOf(hex: string): Spot {
  const { l, c, h } = toOklch(hex);
  const most = strongest(l, h);
  // Black, white and greys have no hue worth keeping
  return {
    hue: c < 0.004 ? START.hue : h,
    light: Math.min(100, l * 100),
    strength: most > 0.004 ? Math.min(100, (c / most) * 100) : 0,
  };
}
let grid: Oklch[] | undefined;
/** The strongest colour at each point of the field. Only worked out once, so that the field can follow the slider. */
const strongestGrid = () =>
  (grid ??= Array.from({ length: ACROSS * DOWN }, (_, i) => {
    const [l, h] = [1 - Math.floor(i / ACROSS) / (DOWN - 1), ((i % ACROSS) / (ACROSS - 1)) * 360];
    return { l, c: strongest(l, h), h };
  }));
const between = (least: number, value: number, most: number) => Math.min(most, Math.max(least, value));

/** All colours: the hue from left to right, light at the top, and a slider for how strong they are. */
export default function ColourField({ first, onPick }: { first: string | undefined; onPick: (hex: string) => void }) {
  const [spot, setSpot] = useState(() => (first ? spotOf(first) : START));
  const field = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { hue, light, strength } = spot;
  const hex = toHex(colourOf(spot));

  useEffect(() => {
    const context = canvas.current!.getContext("2d")!;
    const picture = context.createImageData(ACROSS, DOWN);
    strongestGrid().forEach((most, i) =>
      picture.data.set([...toRgb({ ...most, c: (most.c * strength) / 100 }), 255], i * 4),
    );
    context.putImageData(picture, 0, 0);
  }, [strength]);

  const change = (part: Partial<Spot>) => {
    const next = { ...spot, ...part };
    setSpot(next);
    onPick(toHex(colourOf(next)));
  };
  function point(e: PointerEvent) {
    const { left, top, width, height } = field.current!.getBoundingClientRect();
    change({
      hue: between(0, (e.clientX - left) / width, 1) * 360,
      light: between(0, 1 - (e.clientY - top) / height, 1) * 100,
    });
  }
  function key(e: KeyboardEvent) {
    const step = e.shiftKey ? 10 : 2;
    const part = {
      ArrowLeft: { hue: (hue - step + 360) % 360 },
      ArrowRight: { hue: (hue + step) % 360 },
      ArrowUp: { light: between(0, light + step, 100) },
      ArrowDown: { light: between(0, light - step, 100) },
    }[e.key];
    if (!part) return;
    e.preventDefault();
    change(part);
  }

  return (
    <div className="colours">
      <div
        ref={field}
        className="field"
        role="group"
        aria-label="Colour"
        onKeyDown={key}
        onPointerDown={(e) => {
          if (e.button) return;
          e.preventDefault(); // or the text around it gets selected
          e.currentTarget.setPointerCapture(e.pointerId);
          field.current!.querySelector("input")!.focus({ preventScroll: true });
          point(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
        }}
      >
        <canvas ref={canvas} width={ACROSS} height={DOWN} aria-hidden />
        <input
          className="heard"
          type="range"
          min={0}
          max={360}
          step="any"
          value={hue}
          aria-label="Hue"
          aria-valuetext={nameOf(hue)}
          onChange={(e) => change({ hue: Number(e.target.value) })}
        />
        <input
          className="heard"
          type="range"
          min={0}
          max={100}
          step="any"
          value={light}
          aria-label="Lightness"
          aria-valuetext={`${Math.round(light)}%`}
          onChange={(e) => change({ light: Number(e.target.value) })}
        />
        <i style={{ left: `${(hue / 360) * 100}%`, top: `${100 - light}%`, background: hex }} />
      </div>
      <label>
        <span>Strength</span>
        <input
          className="slide"
          type="range"
          min={0}
          max={100}
          value={Math.round(strength)}
          style={
            {
              "--track": `linear-gradient(90deg, ${[0, 25, 50, 75, 100].map((s) => toHex(colourOf({ hue, light, strength: s }))).join(",")})`,
            } as CSSProperties
          }
          onChange={(e) => change({ strength: Number(e.target.value) })}
        />
      </label>
    </div>
  );
}
