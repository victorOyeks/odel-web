"use client";

import { useEffect, useState } from "react";
import type { CloseNotice } from "@/lib/types-b11";
import { Banner } from "@/components/ui/banner";
import { Icon } from "@/components/ui/icon";

const KEY = "odel.closeNotice.dismissed";

/**
 * The read-only notice for coordinators, lecturers and other staff (GET /academic/close-notice): the newest closed semester
 * of the active session. It shows on every page until dismissed; a newer close shows again.
 */
export function CloseNoticeBanner({ notice }: { notice: CloseNotice }) {
  const id = notice.semester?.id ?? null;
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    let dismissed: string | null = null;
    try {
      dismissed = window.localStorage.getItem(KEY);
    } catch {
      // private mode: show it
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the dismissal lives in this browser only
    setHidden(!id || dismissed === id);
  }, [id]);
  if (hidden || !notice.message || !notice.semester) return null;
  return (
    <div className="relative">
      <Banner tone="info" icon="lock" title={`${notice.semester.label} is closed · read-only`}>
        {notice.message}
      </Banner>
      <button
        type="button"
        aria-label="Dismiss the notice"
        onClick={() => {
          try {
            window.localStorage.setItem(KEY, id!);
          } catch {
            // nothing to keep
          }
          setHidden(true);
        }}
        className="absolute top-2 right-2 flex size-10 items-center justify-center rounded-full text-ink-2 hover:bg-black/5"
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
