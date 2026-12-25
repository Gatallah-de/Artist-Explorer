"use client";
import { useEffect } from "react";

/** Takes the deadline of an old link (see OldLink) out of the address again. */
export default function CleanAddress() {
  useEffect(() => {
    const url = new URL(location.href);
    if (!url.searchParams.has("by")) return;
    url.searchParams.delete("by");
    history.replaceState(null, "", url);
  }, []);
  return null;
}
