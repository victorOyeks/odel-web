"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { clock12, untilLabel } from "@/lib/b4";
import type { JoinOut, StudentClass } from "@/lib/types-b4";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { CopyButton } from "./bits";

function useNow(every = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), every);
    return () => window.clearInterval(t);
  }, [every]);
  return now;
}

/**
 * C-02 / C-03 Join: off until 10 minutes before ("Join opens at 5:50 pm"), with a countdown; on in the window. Pressing Join
 * gets the link (only the API hands it out, inside the window) and shows C-04: the name to join with, copy, open the meeting,
 * and E-21 help when the meeting does not open.
 */
export function JoinBox({ c, compact = false }: { c: StudentClass; compact?: boolean }) {
  const router = useRouter();
  const now = useNow(c.state === "UPCOMING" || c.state === "JOIN_OPEN" || c.state === "LIVE" ? 1000 : 60_000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [join, setJoin] = useState<JoinOut | null>(null);
  const opens = Date.parse(c.joinOpensAt);
  const starts = Date.parse(c.startsAt);
  const ends = Date.parse(c.endsAt);
  const cancelled = c.status === "CANCELLED";
  // The server's word wins (its clock can be moved on dev); the browser's clock only opens Join while the page stays open.
  const serverOpen = c.state === "JOIN_OPEN" || c.state === "LIVE";
  const ended = !cancelled && (c.state === "ENDED" || (serverOpen && now >= ends));
  const open = !cancelled && !ended && (serverOpen || (c.state === "UPCOMING" && now >= opens && now < ends));

  // When the window opens or the class ends, the server's view changes: fetch it again.
  useEffect(() => {
    if (cancelled) return;
    const next = [opens, starts, ends].find((t) => t > Date.now());
    if (!next) return;
    const t = window.setTimeout(() => router.refresh(), Math.min(next - Date.now() + 500, 2_147_000_000));
    return () => window.clearTimeout(t);
  }, [cancelled, opens, starts, ends, router]);

  if (cancelled) return null;
  const countdown = c.state === "LIVE" ? "Live now" : now < starts ? `Starts in ${untilLabel(starts - now)}` : serverOpen || now < ends ? "Live now" : null;

  async function press() {
    setBusy(true);
    setError(null);
    const r = await api<JoinOut>("POST", `/live/me/classes/${c.id}/join`);
    setBusy(false);
    if (r.ok) setJoin(r.data);
    else {
      setError(r.error.message ?? "We could not get the meeting link. Try again in a minute.");
      if (r.error.error === "class_ended" || r.error.error === "cancelled") router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        {ended ? (
          <span className="inline-flex h-12 items-center gap-2 rounded-md bg-subtle px-4 text-label text-ink-2 md:h-10">
            <Icon name="videocam" /> Ended at {clock12(c.endTime)}
          </span>
        ) : open ? (
          <Button size={compact ? "md" : "lg"} leadingIcon="videocam" loading={busy} onClick={press}>
            Join class
          </Button>
        ) : (
          <span aria-disabled="true" className="inline-flex h-12 items-center gap-2 rounded-md bg-muted px-4 text-label text-ink-3 md:h-10">
            <Icon name="videocam" /> {c.joinLabel}
          </span>
        )}
        {countdown && !ended ? (
          <span className={now >= starts ? "flex items-center gap-1.5 text-label text-success-ink" : "text-body-sm text-ink-2"} aria-live="polite">
            {now >= starts ? <span aria-hidden="true" className="size-2 rounded-full bg-success" /> : null}
            {countdown}
          </span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      {join ? <JoinSheet c={c} join={join} onClose={() => setJoin(null)} /> : null}
    </div>
  );
}

function JoinSheet({ c, join, onClose }: { c: StudentClass; join: JoinOut; onClose: () => void }) {
  const [help, setHelp] = useState(false);
  const name = join.joinAs ?? c.joinAs;
  return (
    <Panel
      open
      onClose={onClose}
      width="sm"
      title="Before you join"
      description={`${c.course.code} · ${c.title}`}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Close
          </Button>
          <a href={join.url} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-brand px-5 text-label-lg text-white hover:brightness-110">
            <Icon name="open_in_new" /> Open the meeting
          </a>
        </>
      }
    >
      {name ? (
        <div className="flex flex-col gap-2 rounded-lg bg-brand-subtle p-4">
          <p className="text-body text-ink-2">Join as</p>
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 text-h3 text-ink">{name}</p>
            <CopyButton value={name} label="Copy name" />
          </div>
          <p className="text-body-sm text-ink-2">{join.advice ?? c.joinAdvice}</p>
        </div>
      ) : null}
      <ul className="flex flex-col gap-2 text-body text-ink-2">
        <li className="flex gap-2">
          <Icon name="badge" className="text-icon-2" /> If the meeting asks for your name, type it exactly as above. In Meet you can change it before you press Join.
        </li>
        <li className="flex gap-2">
          <Icon name="timer" className="text-icon-2" /> Stay 30 minutes or more to be marked present.
        </li>
        <li className="flex gap-2">
          <Icon name="speed" className="text-icon-2" /> About 150 MB an hour with your camera off. Turn the camera off to save data.
        </li>
      </ul>
      <button type="button" onClick={() => setHelp(!help)} aria-expanded={help} className="flex min-h-12 items-center gap-2 text-left text-label text-brand md:min-h-0">
        <Icon name={help ? "expand_less" : "expand_more"} /> The meeting does not open?
      </button>
      {help ? (
        <div className="flex flex-col gap-2 rounded-md bg-subtle p-3 text-body text-ink-2">
          <p>{join.fallback ?? "If Meet does not open, copy the link into Chrome, or install the Google Meet app."}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 truncate font-mono text-body-sm text-ink">{join.url}</span>
            <CopyButton value={join.url} label="Copy link" />
          </div>
          <p className="text-body-sm">On a phone, the Google Meet, Zoom or Teams app opens the link best. On a laptop, use Chrome or Edge and allow the microphone when asked.</p>
        </div>
      ) : null}
    </Panel>
  );
}
