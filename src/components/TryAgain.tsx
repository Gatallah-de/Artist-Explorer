"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export default function TryAgain({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <div role="alert" className="space-y-3 text-sm">
      <p className="text-muted">{children}</p>
      <button type="button" className="chip min-h-[44px] px-4" disabled={busy} onClick={() => start(() => router.refresh())}>
        {busy ? "Trying again" : "Try again"}
      </button>
    </div>
  );
}
