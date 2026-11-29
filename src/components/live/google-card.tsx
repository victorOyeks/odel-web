"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { GoogleStatus } from "@/lib/types-b4";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";

/** Connect Google is a full browser navigation: the API answers with a redirect to Google's consent page. */
export const connectHref = (returnTo: string) => `/api/v1/live/google/connect?returnTo=${encodeURIComponent(returnTo)}`;

export const GOOGLE_ERRORS: Record<string, string> = {
  cancelled: "You did not allow access on Google's page, so nothing changed. Press Connect Google to try again.",
  missing_access: "Tick every box Google shows: we need your calendar, Meet and Meet recordings. Press Connect Google to try again.",
  expired: "The connection took too long or was finished by someone else. Press Connect Google to start again.",
  forbidden: "Your role cannot connect Google here. Switch to your lecturer role, or ask the ODeL office.",
};

/** LC-02b: the lecturer's Google account (connected, not connected, needs reconnecting). */
export function GoogleCard({ google, returnTo = "/staff/live-classes" }: { google: GoogleStatus; returnTo?: string }) {
  const router = useRouter();
  const act = useAction();
  const [confirm, setConfirm] = useState(false);
  const s = google.status;
  return (
    <section aria-labelledby="google" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Icon name="videocam" className="text-brand" />
        <h2 id="google" className="flex-1 text-h4 text-ink">
          Google Meet
        </h2>
        {s === "CONNECTED" ? <Badge tone="success">Connected</Badge> : s === "NEEDS_RECONNECT" ? <Badge tone="danger">Expired</Badge> : <Badge>Not connected</Badge>}
      </div>
      {s === "CONNECTED" ? (
        <>
          <p className="text-body text-ink-2">
            Meet links are created in <span className="font-semibold text-ink">{google.email}</span>&apos;s Google Calendar.
          </p>
          {!google.canRecord && google.recordingNote ? <p className="rounded-md bg-subtle p-3 text-body-sm text-ink-2">{google.recordingNote}</p> : null}
          <Button variant="ghost" size="sm" className="w-fit" leadingIcon="logout" onClick={() => setConfirm(true)}>
            Disconnect
          </Button>
        </>
      ) : (
        <>
          <p className="text-body text-ink-2">{google.message ?? "Connect your Google account so we can create Meet links for your classes."}</p>
          <a href={connectHref(returnTo)} className="inline-flex h-12 w-fit items-center gap-2 rounded-md bg-brand px-4 text-label text-white hover:brightness-110 md:h-10">
            <Icon name={s === "NEEDS_RECONNECT" ? "refresh" : "link"} />
            {s === "NEEDS_RECONNECT" ? "Reconnect Google" : "Connect Google"}
          </a>
          <p className="text-body-sm text-ink-3">
            {google.defaultMode === "LINK" ? "Your university does not use Google for staff. You can also paste a Teams or Zoom link when you schedule." : "Or paste a Teams or Zoom link when you schedule."}
          </p>
        </>
      )}
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        icon="link"
        title="Disconnect Google?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={act.busy === "dis"}
              onClick={async () => {
                const r = await act.run("dis", "DELETE", "/live/google");
                if (r.ok) {
                  setConfirm(false);
                  router.refresh();
                }
              }}
            >
              Disconnect
            </Button>
          </>
        }
      >
        Classes already scheduled keep their Meet links. New Meet classes need Google connected again.
        {act.error ? <span className="mt-2 block text-danger">{act.error.message}</span> : null}
      </Dialog>
    </section>
  );
}
