"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { keepPicture, pictureOf } from "@/lib/motion";

type Props = { id?: string | undefined; title: string; sizes: string; className?: string; eager?: boolean; decorative?: boolean; /** Main colour of the cover, seen until it is there */ tint?: string | undefined };

const WAITS = [1500, 4000]; // ms before trying a cover again
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Album cover from our own /cover route. Without a picture it becomes a plain sleeve with the title. */
export default function Cover(props: Props) {
  return <Picture key={props.id} {...props} />;
}

function Picture({ id, title, sizes, className = "", eager = false, decorative = false, tint }: Props) {
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const img = useRef<HTMLImageElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const loaded = () => {
    const el = img.current;
    if (!el || !id) return;
    keepPicture(id, el.currentSrc);
    el.style.backgroundImage = "";
  };

  /** Slow or failed: that happens with new covers, and a second try usually works. */
  const failed = async () => {
    const status = await fetch(img.current?.currentSrc || `/cover/${id}/320.webp`).then(async (r) => { await r.blob(); return r.status; }).catch(() => 0);
    if (status === 404 || (status !== 200 && attempt >= WAITS.length) || attempt > WAITS.length) return setMissing(true);
    timer.current = setTimeout(() => setAttempt(attempt + 1), status === 200 ? 0 : WAITS[attempt]);
  };

  // A copy the browser already has fills the place at once
  useBeforePaint(() => {
    const el = img.current;
    const before = id && pictureOf(id);
    if (el && before && !el.complete) el.style.backgroundImage = `url("${before}")`;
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
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={attempt} // a new element is what makes the browser ask again
      ref={img}
      data-cover={id}
      className={`cover ${className}`}
      src={`/cover/${id}/320.webp`}
      srcSet={`/cover/${id}/160.webp 160w, /cover/${id}/320.webp 320w, /cover/${id}/640.webp 640w`}
      sizes={sizes}
      alt={decorative ? "" : `Cover of ${title}`}
      width={320}
      height={320}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding="async"
      style={tint ? { backgroundColor: tint } : undefined}
      onLoad={loaded}
      onError={() => void failed()}
    />
  );
}
