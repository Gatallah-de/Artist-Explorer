"use client";
// The back of a record sleeve, which turns over once per visit.
// Used by the page About.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";

const TURNED = "ae:turned"; // in the session storage, so once per visit
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const never = () => () => {};

function turnOnce(sleeve: HTMLElement) {
  try {
    if (sessionStorage.getItem(TURNED)) return;
    sessionStorage.setItem(TURNED, "1");
    sleeve.dataset.turn = "";
  } catch {}
}
/** The same for a page that comes from the server. It runs before the first paint, or the front would appear after the back. */
const TURN_ONCE = `try{if(!sessionStorage.getItem("${TURNED}")){sessionStorage.setItem("${TURNED}","1");document.currentScript.parentElement.dataset.turn=""}}catch{}`;

/** The back of a sleeve. Once per visit the sleeve turns over behind its text, which stays where it is and can be read at once. */
export default function BackSleeve({ children }: { children: ReactNode }) {
  const sleeve = useRef<HTMLDivElement>(null);
  // React doesn't run scripts, so there is one only in the page from the server
  const fromServer = useSyncExternalStore(never, () => false, () => true);
  useBeforePaint(() => turnOnce(sleeve.current!), []);
  return (
    <div ref={sleeve} className="back-sleeve" suppressHydrationWarning>
      <div className="turning" aria-hidden>
        <div className="leaf"><div className="front"><i /><i /><i /><i /></div><div className="reverse" /></div>
      </div>
      {fromServer && <script dangerouslySetInnerHTML={{ __html: TURN_ONCE }} />}
      {children}
    </div>
  );
}
