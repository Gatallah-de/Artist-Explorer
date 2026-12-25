"use client";
import Hero from "./Hero";
import { recall, type Glimpse } from "./MusicLink";

/** Shown while a page loads: what we already know, and empty rows for the rest. */
export default function Loading({ id, known }: { id: string; known?: Glimpse | undefined }) {
  const now = recall(id) ?? known;
  return (
    <div className="space-y-8 md:space-y-12" aria-busy="true">
      <Hero size="lg" align="start" title={now?.title ?? "Loading"} subtitle={now?.sub ?? ""} cover={now?.cover} />
      <Rows label="Loading the rest" />
    </div>
  );
}

export function Rows({ label, count = 5 }: { label: string; count?: number }) {
  return (
    <div className="card p-6" role="status">
      <p className="text-sm text-muted">{label}</p>
      {Array.from({ length: count }, (_, i) => <div key={i} aria-hidden className="mt-4 h-4 rounded bg-white/5" style={{ width: `${85 - ((i * 17) % 40)}%` }} />)}
    </div>
  );
}
