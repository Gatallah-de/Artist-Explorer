"use client";
import { useEffect, useRef, useState } from "react";

type Props = { id?: string | undefined; title: string; sizes: string; className?: string; eager?: boolean; decorative?: boolean };

/** Album cover from our own /cover route. Shows the title if there is no picture. */
export default function Cover({ id, title, sizes, className = "", eager = false, decorative = false }: Props) {
  const [broken, setBroken] = useState<string>();
  const img = useRef<HTMLImageElement>(null);
  // The picture may have failed before React was ready to hear about it
  useEffect(() => {
    if (id && img.current?.complete && img.current.naturalWidth === 0) setBroken(id);
  }, [id]);

  if (!id || broken === id) {
    return (
      <div className={`grid place-items-center overflow-hidden bg-white/5 p-2 text-center text-xs text-muted ${className}`} aria-hidden={decorative || undefined}>
        <span className="line-clamp-3">{title}</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={img}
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
      className={`object-cover ${className}`}
    />
  );
}
