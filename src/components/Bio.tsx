"use client";
// A long text that opens with a button.
// Used by the artist page.
import { useEffect, useRef, useState, type ReactNode } from "react";

/** A text in a place of fixed size. If it's longer, a button shows the rest. */
export default function Bio({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = box.current!;
    const look = new ResizeObserver(() => setLong(el.scrollHeight > el.parentElement!.clientHeight + 2));
    look.observe(el.parentElement!);
    return () => look.disconnect();
  }, []);
  return (
    <>
      <div ref={box} className="fit" data-long={(long && !open) || undefined} data-open={open || undefined}>{children}</div>
      {long && !open && <button type="button" className="text" onClick={() => setOpen(true)}>Read more</button>}
    </>
  );
}
