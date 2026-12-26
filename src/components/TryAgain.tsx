"use client";
// A message with a button that loads the page again.
// Used by the pages of albums, artists and people.
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export default function TryAgain({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <div role="alert" className="again">
      <p>{children}</p>
      <button type="button" className="button" disabled={busy} onClick={() => start(() => router.refresh())}>{busy ? "Trying again" : "Try again"}</button>
    </div>
  );
}
