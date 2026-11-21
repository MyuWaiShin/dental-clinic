"use client";
// Reloads the page's data every so often (without reloading the page), so a
// screen left open stays up to date, e.g. who is late on the Today screen.
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function AutoRefresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      // Not while the tab is hidden: no point, and it saves the database.
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
