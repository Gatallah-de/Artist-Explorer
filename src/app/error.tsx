"use client";
// What people see when a page breaks.
// Next.js shows it instead of the page.
import { useEffect } from "react";
import Paint from "@/components/Paint";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert" className="wrap plain">
      <Paint />
      <h1 className="name">This page didn’t load</h1>
      <p>Something went wrong on our side.</p>
      <button type="button" className="button" onClick={reset}>Try again</button>
    </div>
  );
}
