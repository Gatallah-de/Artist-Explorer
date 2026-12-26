"use client";
// An album cover that gets sharper step by step, or a plain sleeve if there is none.
// Used wherever a cover is shown.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { drawCover, keepPicture, pictureOf, widthOf } from "@/lib/pictures";

type Props = {
  id?: string | undefined;
  title: string;
  sizes: string;
  className?: string;
  eager?: boolean;
  decorative?: boolean;
  /** Main colour of the cover, seen until it is there */
  tint?: string | undefined;
  /** The widest picture is stored too, so it can load right away */
  sharp?: boolean | undefined;
};

const WAITS = [1500, 4000]; // ms before trying a cover again
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const never = () => () => undefined;
const srcSet = (id: string, widths: number[]) => widths.map((w) => `/cover/${id}/${w}.webp ${w}w`).join(", ");

/** Album cover from our own /cover route. Without a picture it becomes a plain sleeve with the title. */
export default function Cover(props: Props) {
  return <Picture key={props.id} {...props} />;
}

function Picture({ id, title, sizes, className = "", eager = false, decorative = false, tint, sharp = false }: Props) {
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // A picture of this cover that is already loaded is shown at once. The sharper one follows when it is ready.
  const fromServer = useSyncExternalStore(never, () => false, () => true);
  const [ready, setReady] = useState(() => (id && !fromServer ? pictureOf(id) : undefined));
  const img = useRef<HTMLImageElement>(null);
  // Usually the browser still has the file. If not, the picture is drawn from memory instead of loaded again.
  const [drawn, setDrawn] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useBeforePaint(() => {
    if (ready && !drawn && !img.current?.complete) setDrawn(true);
    else if (ready && drawn && canvas.current) drawCover(canvas.current, ready.img, canvas.current.clientWidth);
  }, [ready, drawn]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const loaded = () => {
    const el = img.current;
    if (!el || !id) return;
    keepPicture(id, el.currentSrc);
    void sharpen(widthOf(el.currentSrc));
  };

  /**
   * Goes on to wider pictures until the cover is as sharp as the screen. They load out of sight and
   * take the place of the one before when they are ready. 640 often comes from the slow archive,
   * so 320 is always there first.
   */
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  const sharpening = useRef(false);
  async function sharpen(have: number) {
    if (!id || sharpening.current) return;
    sharpening.current = true;
    for (const width of [320, 640]) {
      const el = img.current ?? canvas.current;
      if (gone.current || !el) break;
      if (width <= have || el.clientWidth * devicePixelRatio <= have * 1.1) continue;
      const next = new Image();
      if (!eager) next.fetchPriority = "low";
      next.src = `/cover/${id}/${width}.webp`;
      const isLoaded = await next.decode().then(() => true, () => false);
      if (!isLoaded) break;
      keepPicture(id, next.src, next);
      have = width;
      if (!gone.current) setReady(pictureOf(id));
    }
    sharpening.current = false;
  }

  /** Slow or failed: that happens with new covers, and a second try usually works. */
  const failed = async () => {
    const status = await fetch(img.current?.currentSrc || `/cover/${id}/320.webp`)
      .then(async (r) => {
        await r.blob();
        return r.status;
      })
      .catch(() => 0);
    const hasNone = status === 404;
    const triedEnough = attempt > WAITS.length || (status !== 200 && attempt === WAITS.length);
    if (hasNone || triedEnough) return setMissing(true);
    timer.current = setTimeout(() => setAttempt(attempt + 1), status === 200 ? 0 : WAITS[attempt]);
  };

  useEffect(() => {
    if (ready) void sharpen(ready.width);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // It may have loaded or failed before React was ready to hear about it
  useEffect(() => {
    if (!img.current?.complete) return;
    if (img.current.naturalWidth) loaded();
    else void failed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!id || missing) {
    return (
      <span data-cover={id} className={`cover sleeve ${className}`} aria-hidden={decorative || undefined}>
        <span>{title}</span>
      </span>
    );
  }
  if (drawn) {
    return (
      <canvas
        ref={canvas}
        data-cover={id}
        className={`cover ${className}`}
        {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": `Cover of ${title}` })}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={attempt} // a new element is what makes the browser ask again
      ref={img}
      data-cover={id}
      className={`cover ${className}`}
      {...(ready
        ? { src: ready.src }
        : { src: `/cover/${id}/320.webp`, srcSet: srcSet(id, sharp ? [160, 320, 640] : [160, 320]), sizes })}
      alt={decorative ? "" : `Cover of ${title}`}
      width={320}
      height={320}
      loading={eager || ready ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding={ready ? "sync" : "async"}
      style={tint ? { backgroundColor: tint } : undefined}
      onLoad={loaded}
      onError={() => void failed()}
    />
  );
}
