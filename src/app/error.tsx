"use client";
import { useEffect } from "react";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert" className="card space-y-3 p-6">
      <h1 className="text-xl font-semibold">This page didn’t load</h1>
      <button type="button" className="chip min-h-[44px] px-4" onClick={reset}>Try again</button>
    </div>
  );
}
