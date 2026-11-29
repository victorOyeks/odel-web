"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PROGRESS_DIRTY } from "@/lib/b3";

/**
 * On the week, course, My courses and Home pages: when the player saved progress on the way out (or the tab comes back into
 * view after watching elsewhere), fetch the page again so Done, the bars and Continue are never from before. Costs one small
 * request only when something changed.
 */
export function FreshProgress() {
  const router = useRouter();
  useEffect(() => {
    const check = () => {
      let dirty: string | null = null;
      try {
        dirty = sessionStorage.getItem(PROGRESS_DIRTY);
        if (dirty) sessionStorage.removeItem(PROGRESS_DIRTY);
      } catch {
        return;
      }
      // the player's last save is a keepalive request that may still be on its way: give it a moment
      if (dirty) window.setTimeout(() => router.refresh(), 700);
    };
    check();
    const onShow = () => document.visibilityState === "visible" && check();
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [router]);
  return null;
}
