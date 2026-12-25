"use client";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { drawCover, keepPicture, pictureOf } from "@/lib/motion";

type Props = { id?: string | undefined; title: string; sizes: string; className?: string; eager?: boolean; decorative?: boolean; /** Main colour of the cover, seen until it is there */ tint?: string | undefined };

const WAITS = [1500, 4000]; // ms before trying a cover again
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const never = () => () => undefined;
const srcSet = (id: string) => [160, 320, 640].map((w) => `/cover/${id}/${w}.webp ${w}w`).join(", ");

/** Album cover from our own /cover route. Without a picture it becomes a plain sleeve with the title. */
export default function Cover(props: Props) {
  return <Picture key={props.id} {...props} />;
}

function Picture({ id, title, sizes, className = "", eager = false, decorative = false, tint }: Props) {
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
    if (el && id) keepPicture(id, el.currentSrc);
  };

  /** Slow or failed: that happens with new covers, and a second try usually works. */
  const failed = async () => {
    const status = await fetch(img.current?.currentSrc || `/cover/${id}/320.webp`).then(async (r) => { await r.blob(); return r.status; }).catch(() => 0);
    if (status === 404 || (status !== 200 && attempt >= WAITS.length) || attempt > WAITS.length) return setMissing(true);
    timer.current = setTimeout(() => setAttempt(attempt + 1), status === 200 ? 0 : WAITS[attempt]);
  };

  useEffect(() => {
    const el = img.current ?? canvas.current;
    if (!el || !id || !ready || ready.width >= 640 || el.clientWidth * devicePixelRatio <= ready.width * 1.1) return;
    let gone = false;
    const sharper = new Image();
    sharper.sizes = sizes;
    sharper.srcset = srcSet(id);
    sharper.decode().then(() => {
      keepPicture(id, sharper.currentSrc, sharper);
      if (!gone) setReady(pictureOf(id));
    }, () => undefined);
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  // It may have loaded or failed before React was ready to hear about it
  useEffect(() => {
    if (!img.current?.complete) return;
    if (img.current.naturalWidth) loaded();
    else void failed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!id || missing) {
    return <span data-cover={id} className={`cover sleeve ${className}`} aria-hidden={decorative || undefined}><span>{title}</span></span>;
  }
  if (drawn) return <canvas ref={canvas} data-cover={id} className={`cover ${className}`} {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": `Cover of ${title}` })} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={attempt} // a new element is what makes the browser ask again
      ref={img}
      data-cover={id}
      className={`cover ${className}`}
      {...(ready ? { src: ready.src } : { src: `/cover/${id}/320.webp`, srcSet: srcSet(id), sizes })}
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
