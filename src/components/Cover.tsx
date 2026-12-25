"use client";
import { useEffect, useRef, useState } from "react";

type Props = { id?: string | undefined; title: string; sizes: string; className?: string; eager?: boolean; decorative?: boolean };

/** Album cover from our own /cover route. Without a picture it becomes a plain sleeve with the title. */
export default function Cover({ id, title, sizes, className = "", eager = false, decorative = false }: Props) {
  const [broken, setBroken] = useState<string>();
  const img = useRef<HTMLImageElement>(null);
  // The picture may have failed before React was ready to hear about it
  useEffect(() => {
    if (id && img.current?.complete && img.current.naturalWidth === 0) setBroken(id);
  }, [id]);

  if (!id || broken === id) {
    return <span className={`cover sleeve ${className}`} aria-hidden={decorative || undefined}><span>{title}</span></span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={img}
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
      onError={() => setBroken(id)}
    />
  );
}
