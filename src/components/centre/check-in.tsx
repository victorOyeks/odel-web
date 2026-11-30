"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { renderSVG } from "uqr";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import type { Attendance, CheckInView, InPersonSession } from "@/lib/types-b7";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextField } from "@/components/ui/text-field";

/**
 * CD-06c / CD-06f the check-in QR on the coordinator's screen (big enough for a projector): it changes every 20 seconds,
 * the typed code under it, a countdown, "N of M checked in" and the latest check-ins; students not on the list are shown.
 * CD-06g after closing: the counts and a link to the register.
 */
export function CheckInScreen({ session, initial, canOpen, centreQ }: { session: InPersonSession; initial: CheckInView; canOpen: boolean; centreQ: string }) {
  const [v, setV] = useState(initial);
  const [left, setLeft] = useState(initial.refreshInSeconds ?? 20);
  const [late, setLate] = useState(String(initial.lateAfterMinutes ?? session.checkIn.lateAfterMinutes ?? 15));
  const [closed, setClosed] = useState<Attendance | null>(null);
  const [lost, setLost] = useState(false);
  const act = useAction();
  const box = useRef<HTMLDivElement>(null);
  const regHref = `/staff/centre/sessions/${session.id}${centreQ ? `?${centreQ}` : ""}`;

  const poll = useCallback(async () => {
    const r = await api<CheckInView>("GET", `/centre/sessions/${session.id}/check-in`);
    if (r.ok) {
      setV(r.data);
      setLost(false);
    } else setLost(true);
  }, [session.id]);

  // Poll every 4 seconds while open; read again as soon as the code runs out.
  useEffect(() => {
    if (!v.open) return;
    const t = window.setInterval(poll, 4000);
    return () => window.clearInterval(t);
  }, [v.open, poll]);
  useEffect(() => {
    if (!v.open || !v.expiresAt) return;
    const tick = () => {
      const s = Math.max(0, Math.ceil((Date.parse(v.expiresAt!) - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) void poll();
    };
    tick();
    const t = window.setInterval(tick, 500);
    return () => window.clearInterval(t);
  }, [v.open, v.expiresAt, poll]);

  if (closed)
    return (
      <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
        <h2 className="text-h3 text-ink">Check-in closed</h2>
        <p className="text-body-lg text-ink">
          {closed.counts.present + closed.counts.late} of {closed.counts.expected} checked in · {closed.counts.present} present · {closed.counts.late} late · {closed.counts.notMarked} not marked yet
        </p>
        <p className="text-body text-ink-2">Mark the students who are here but did not check in, then save the register.</p>
        <div>
          <ButtonLink href={regHref} leadingIcon="fact_check">
            Go to the register
          </ButtonLink>
        </div>
      </section>
    );

  if (!v.open)
    return (
      <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
        <h2 className="text-h3 text-ink">{v.closedAt ? "Check-in is closed" : "Open check-in"}</h2>
        <p className="text-body text-ink-2">
          Students on the list scan the code on this screen with their phone, or type the 6-character code under it. Only students on the list are counted, once each. {v.checkedIn ? `${v.checkedIn} of ${v.expected} are already in.` : ""}
        </p>
        {act.error ? <Banner tone="danger" title={act.error.message ?? "Check-in did not open. Try again."} /> : null}
        {canOpen && session.status !== "CANCELLED" && session.when !== "PAST" ? (
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await act.run<CheckInView>("open", "POST", `/centre/sessions/${session.id}/check-in/open`, { lateAfterMinutes: Number(late) || 15 });
              if (r.ok) setV(r.data);
            }}
          >
            <TextField label="Late after (minutes from the start)" type="number" min={0} max={120} value={late} onChange={(e) => setLate(e.target.value)} className="sm:max-w-xs" />
            <Button type="submit" leadingIcon="devices" loading={act.busy === "open"}>
              {v.closedAt ? "Open check-in again" : "Open check-in"}
            </Button>
          </form>
        ) : null}
        <div>
          <ButtonLink href={regHref} variant="secondary">
            Go to the register
          </ButtonLink>
        </div>
      </section>
    );

  return (
    <div ref={box} className="flex flex-col gap-4 bg-canvas">
      {lost ? <Banner tone="offline" title="Connection lost">The code on screen may be out of date. It comes back when the connection does.</Banner> : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="flex flex-col items-center gap-4 rounded-lg border border-line bg-surface p-6">
          <p className="text-h4 text-ink">Scan to check in · {session.title}</p>
          {v.url ? (
            <span className="block aspect-square w-full max-w-[min(52vh,480px)] rounded-md bg-white p-3" role="img" aria-label="Check-in QR code" data-token={v.token} dangerouslySetInnerHTML={{ __html: renderSVG(v.url, { border: 0, ecc: "M" }) }} />
          ) : null}
          <p className="text-body text-ink-2">No camera? Type this code on the check-in page:</p>
          <p className="font-mono text-[clamp(2.5rem,7vw,5rem)] leading-none font-bold tracking-[0.15em] text-ink" aria-label={`Code ${v.code?.split("").join(" ")}`} data-code={v.code}>
            {v.codeLabel}
          </p>
          <p className="flex items-center gap-2 text-body-lg text-ink-2" role="timer" aria-live="off">
            <Icon name="timer" /> New code in {left} s · late from {v.lateFrom}
          </p>
        </section>
        <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
          <p className="flex flex-wrap items-baseline gap-x-3 text-brand" role="status" aria-label={v.label ?? `${v.checkedIn} of ${v.expected} checked in`}>
            <span className="font-mono text-[clamp(2.5rem,5vw,4rem)] leading-none font-bold tabular-nums">
              {v.checkedIn} of {v.expected}
            </span>
            <span className="text-h3">checked in</span>
          </p>
          <div>
            <h2 className="text-label-lg text-ink">Just checked in</h2>
            {v.recent?.length ? (
              <ul className="mt-2 flex flex-col divide-y divide-line">
                {v.recent.map((x) => (
                  <li key={`${x.matricNumber}-${x.at}`} className="flex items-center justify-between gap-2 py-2 text-body-lg">
                    <span className="text-ink">{x.fullName}</span>
                    <span className={x.mark === "LATE" ? "text-warning-ink" : "text-success-ink"}>
                      {x.mark === "LATE" ? "Late" : "Present"} · {x.atLabel}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-body text-ink-2">Nobody yet. Names appear here as students check in.</p>
            )}
          </div>
          {v.refused?.length ? (
            <div className="rounded-md bg-warning-subtle p-3">
              <h2 className="text-label-lg text-warning-ink">Not on the list</h2>
              <ul className="mt-1 flex flex-col gap-1 text-body text-warning-ink">
                {v.refused.map((r, i) => (
                  <li key={i}>
                    {r.name} · {r.label}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-auto flex flex-wrap gap-2">
            <Button variant="secondary" leadingIcon="fullscreen" onClick={() => void box.current?.requestFullscreen?.().catch(() => undefined)}>
              Full screen
            </Button>
            {canOpen ? (
              <Button
                variant="danger"
                loading={act.busy === "close"}
                onClick={async () => {
                  const r = await act.run<Attendance>("close", "POST", `/centre/sessions/${session.id}/check-in/close`);
                  if (r.ok) {
                    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
                    setClosed(r.data);
                  }
                }}
              >
                Close check-in
              </Button>
            ) : null}
            <Link href={regHref} className="inline-flex min-h-12 items-center px-2 font-semibold text-brand hover:underline md:min-h-10">
              Register
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
