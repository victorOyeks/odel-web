"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { nameOf } from "@/lib/b7";
import type { CheckInResult, MySessions } from "@/lib/types-b7";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextField } from "@/components/ui/text-field";

type Outcome = { ok: true; r: CheckInResult } | { ok: false; code: string; message: string };

interface Detector {
  detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

/**
 * CI-01 check-in (today's sessions at her centre), CI-02 scan with the phone's camera in the page, CI-02e no camera → type
 * the 6-character code, CI-03 checked in (present or late) or already, CI-02b expired, CI-02c not on the list, CI-02d closed.
 * A QR scanned with the phone's own camera opens this page with ?t=…, which checks her in straight away.
 */
export function StudentCheckIn({ sessions, token }: { sessions: MySessions["items"]; token: string | null }) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<"idle" | "scan" | "type">("idle");
  const [camErr, setCamErr] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const sent = useRef(false);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  const send = useCallback(
    async (body: { token: string } | { code: string }) => {
      setBusy(true);
      const r = await api<CheckInResult>("POST", "/centre/me/check-ins", body);
      setBusy(false);
      stop();
      setOutcome(r.ok ? { ok: true, r: r.data } : { ok: false, code: r.error.error ?? "error", message: r.error.message ?? "That did not work. Try again." });
      if (r.ok) {
        setMode("idle");
        router.refresh(); // "Checked in · 10:04" in the list below
      }
    },
    [stop, router],
  );

  // The QR opened this page: check in with its token once, then take it out of the address so a reload does not send it again.
  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    window.history.replaceState(null, "", "/check-in");
    void send({ token });
  }, [token, send]);

  useEffect(() => stop, [stop]);

  async function scan() {
    setOutcome(null);
    setCamErr(null);
    setMode("scan");
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => undefined);
      }
      if (!BD) {
        setCamErr("This browser cannot read the code inside the page. Open your phone's camera app and point it at the code on the screen, or type the code.");
        return;
      }
      const det = new BD({ formats: ["qr_code"] });
      const loop = async () => {
        if (!stream.current || !video.current) return;
        try {
          const found = await det.detect(video.current);
          const raw = found[0]?.rawValue;
          if (raw) {
            const t = (() => {
              try {
                return new URL(raw).searchParams.get("t");
              } catch {
                return null;
              }
            })();
            if (t) return void send({ token: t });
          }
        } catch {
          // the next frame
        }
        window.setTimeout(loop, 300);
      };
      void loop();
    } catch {
      stop();
      setMode("type");
      setCamErr("Camera not allowed. Type the 6-character code shown under the QR instead, or allow the camera in your browser's settings.");
    }
  }

  const ok = outcome?.ok ? outcome.r : null;
  const fail = outcome && !outcome.ok ? outcome : null;
  const title = (s: MySessions["items"][number]) => (s as { title?: string }).title ?? (typeof s.course === "string" ? s.course : `${s.course.code} tutorial`);

  return (
    <div className="flex flex-col gap-4">
      {busy && !outcome ? (
        <section className="flex flex-col items-center gap-3 rounded-lg border border-line bg-surface p-6 text-center" role="status">
          <Icon name="progress_activity" size={32} className="spin text-brand" />
          <p className="text-body-lg text-ink">Checking you in…</p>
        </section>
      ) : null}

      {ok ? (
        <section className={`flex flex-col items-center gap-3 rounded-lg border-2 bg-surface p-6 text-center ${ok.result === "LATE" ? "border-warning" : "border-success"}`} role="status">
          <span className={`flex size-16 items-center justify-center rounded-full ${ok.result === "LATE" ? "bg-warning-subtle text-warning" : "bg-success-subtle text-success"}`}>
            <Icon name={ok.result === "ALREADY" ? "task_alt" : "check_circle"} size={32} />
          </span>
          <h2 className="text-h3 text-ink">{ok.result === "ALREADY" ? "You are already checked in" : ok.result === "LATE" ? "You're checked in · late" : "You're checked in"}</h2>
          <p className="text-body-lg text-ink">{ok.message}</p>
          <p className="text-body text-ink-2">
            {ok.session.label}
            {nameOf(ok.session.room) ? ` · ${nameOf(ok.session.room)}` : ""}
            {nameOf(ok.session.centre) ? ` · ${nameOf(ok.session.centre)}` : ""}
          </p>
          <Link href="/" className="inline-flex min-h-12 items-center font-semibold text-brand hover:underline">
            Go to Home
          </Link>
        </section>
      ) : null}

      {fail ? (
        <Banner
          tone={fail.code === "qr_expired" || fail.code === "wrong_code" ? "warning" : "danger"}
          title={fail.code === "qr_expired" ? "The code has changed" : fail.code === "not_on_list" ? "You are not on this list" : fail.code === "check_in_closed" ? "Check-in has closed" : fail.code === "wrong_code" ? "That code is not right" : fail.code === "too_many_tries" ? "Too many tries" : "You are not checked in"}
        >
          {fail.message}
        </Banner>
      ) : null}

      {!ok ? (
        <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
          <h2 className="text-h4 text-ink">Check in to a tutorial</h2>
          <p className="text-body text-ink-2">Scan the code on the coordinator&apos;s screen. The code changes every 20 seconds, so scan it when you are in the room.</p>
          {mode === "scan" ? (
            <div className="flex flex-col gap-2">
              <video ref={video} className="aspect-square w-full rounded-md bg-inverse object-cover" playsInline muted aria-label="Camera" />
              {camErr ? <p className="text-body text-warning-ink">{camErr}</p> : <p className="text-body text-ink-2">Point the camera at the code.</p>}
              <Button variant="ghost" onClick={() => { stop(); setMode("type"); }}>
                Type the code instead
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Button block leadingIcon="photo_camera" onClick={scan}>
                Scan the code
              </Button>
              {mode !== "type" ? (
                <Button block variant="secondary" leadingIcon="keyboard" onClick={() => { setMode("type"); setOutcome(null); }}>
                  Type the code instead
                </Button>
              ) : null}
            </div>
          )}
          {mode === "type" ? (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                setOutcome(null);
                void send({ code });
              }}
            >
              {camErr && mode === "type" ? <Banner tone="info" title="No camera" >{camErr}</Banner> : null}
              <TextField label="Code under the QR" placeholder="K7Q 2MX" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" maxLength={9} inputClassName="font-mono text-h3 tracking-[0.2em]" hint="6 letters and numbers. Spaces do not matter." />
              <Button type="submit" block loading={busy}>
                Check in
              </Button>
            </form>
          ) : null}
        </section>
      ) : null}

      <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
        <h2 className="text-label-lg text-ink">Your in-person sessions</h2>
        {sessions.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-col gap-1 py-2">
                <span className="text-body-lg text-ink">{title(s)}</span>
                <span className="text-body text-ink-2">
                  {s.label}
                  {nameOf(s.room) ? ` · ${nameOf(s.room)}` : ""}
                </span>
                <span className="text-body">
                  {s.checkedInLabel ? <span className="text-success-ink">{s.checkedInLabel}</span> : s.checkIn.open ? <span className="font-semibold text-brand">Check-in is open now</span> : <span className="text-ink-2">Check-in opens in the room</span>}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body text-ink-2">No tutorials for you in the next 7 days.</p>
        )}
      </section>
    </div>
  );
}
