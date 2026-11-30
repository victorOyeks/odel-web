"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { clock, timeLabel } from "@/lib/b10";
import type { Answer, MyOnlineExam, MySitting, SnapshotLink, Started, WarningReply } from "@/lib/types-b10";
import type { ApiError } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";

// PX-01 check · PX-01b camera refused · PX-02 consent · PX-04 the exam (camera, photos, autosave, warnings, time) · PX-04d submit ·
// PX-05 back after leaving · PX-06 submitted · PX-07 the review result · a second device refused.

const DEVICE_KEY = "odel.deviceId";

/** A stable id for this browser, kept in local storage (one sitting runs on one device). */
function deviceId(): string {
  try {
    let id = window.localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "no-storage";
  }
}

/** "Chrome 131" and whether it is new enough for the exam. */
function browserInfo(): { name: string; supported: boolean } {
  const ua = navigator.userAgent;
  const pick = (re: RegExp) => Number(ua.match(re)?.[1] ?? 0);
  const [name, version, min] = /Edg\//.test(ua)
    ? ["Edge", pick(/Edg\/(\d+)/), 100]
    : /Firefox\//.test(ua)
      ? ["Firefox", pick(/Firefox\/(\d+)/), 100]
      : /Chrome\//.test(ua)
        ? ["Chrome", pick(/Chrome\/(\d+)/), 100]
        : /Safari\//.test(ua)
          ? ["Safari", pick(/Version\/(\d+)/), 15]
          : ["Browser", 0, 1];
  return { name: version ? `${name} ${version}` : name, supported: !!navigator.mediaDevices?.getUserMedia && version >= min };
}

async function openCamera(): Promise<MediaStream | null> {
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 }, audio: false });
  } catch {
    return null;
  }
}

/** The camera picture in a <video>. */
function CameraPreview({ stream, className }: { stream: MediaStream | null; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return stream ? (
    <video ref={ref} autoPlay muted playsInline aria-label="Your camera" className={className ?? "aspect-[4/3] w-full rounded-md bg-inverse object-cover"} />
  ) : (
    <div className={`flex aspect-[4/3] w-full items-center justify-center rounded-md bg-subtle text-ink-2 ${className ?? ""}`}>
      <Icon name="videocam" size={32} />
    </div>
  );
}

export function OnlineExam({ initial }: { initial: MyOnlineExam }) {
  const [exam, setExam] = useState(initial);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [paper, setPaper] = useState<Started | null>(null);
  const [doneNote, setDoneNote] = useState<string | null>(null);

  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  const post = async <T,>(path: string, body: unknown): Promise<T | null> => {
    setBusy(true);
    setError(null);
    const r = await api<T>("POST", path, body);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return null;
    }
    return r.data;
  };

  const check = async () => {
    const cam = stream ?? (await openCamera());
    if (cam) setStream(cam);
    const b = browserInfo();
    const r = await post<MyOnlineExam>(`/exam/online/exams/${exam.examId}/check`, { cameraAllowed: !!cam, browser: b.name, browserSupported: b.supported, screenWidth: window.screen.width, screenHeight: window.screen.height });
    if (r) setExam(r);
  };

  const start = async () => {
    const cam = stream ?? (await openCamera());
    if (!cam) {
      setError({ error: "camera_blocked", message: "This exam needs your camera, and your browser blocked it. Click the camera icon in the address bar, choose Allow, then try again. If you cannot use a camera, ask the ODeL office for a seat at your centre." });
      return;
    }
    setStream(cam);
    const r = await post<Started>(`/exam/online/exams/${exam.examId}/start`, { deviceId: deviceId() });
    if (r) setPaper(r);
  };

  const finished = useCallback((sitting: MySitting, note: string | null) => {
    setPaper(null);
    setDoneNote(note);
    setExam((e) => ({ ...e, step: "DONE", stepLabel: "Submitted", sitting }));
    setStream((s) => {
      s?.getTracks().forEach((t) => t.stop());
      return null;
    });
  }, []);

  if (paper) return <ExamRunner exam={exam} started={paper} stream={stream} onDone={finished} />;

  const errorBanner = error ? (
    <Banner tone="danger" title={error.error === "camera_blocked" ? "Your camera is blocked" : error.error === "other_device" ? "This exam is open on another device" : error.error === "feature_off" ? "Online exams are switched off" : "That did not work"}>
      {error.message ?? "Try again in a minute."}
    </Banner>
  ) : null;
  const s = exam.sitting;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <p className="text-body text-ink-2">Online exam · proctored</p>
        <h1 className="text-h2 text-ink">{`${exam.course.code} · ${exam.course.title}`}</h1>
        <p className="text-body text-ink-2">{`${exam.windowLabel} · ${exam.durationMinutes === 60 ? "1 hour" : `${exam.durationMinutes} minutes`} · from home, with your camera on`}</p>
      </header>
      <Steps step={exam.step} />
      {errorBanner}

      {exam.step === "CHECK" ? (
        <section className="grid gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex flex-col gap-3">
            <h2 className="text-h3 text-ink">Check your camera and browser</h2>
            <p className="text-body-lg text-ink-2">The exam takes a photo of you every {exam.snapshotIntervalSeconds} seconds. When your browser asks, choose Allow for the camera.</p>
            <ul className="flex flex-col gap-2 text-body text-ink">
              <li className="flex items-center gap-2"><Icon name="videocam" className="text-icon-2" /> A working camera, allowed in the browser</li>
              <li className="flex items-center gap-2"><Icon name="computer" className="text-icon-2" /> The latest Chrome, Edge, Firefox or Safari</li>
              <li className="flex items-center gap-2"><Icon name="wifi" className="text-icon-2" /> A steady internet connection for the whole hour</li>
            </ul>
            <div>
              <Button leadingIcon="photo_camera" loading={busy} onClick={check}>
                {error?.error === "camera_blocked" ? "Check again" : "Check my camera"}
              </Button>
            </div>
            {error?.error === "camera_blocked" ? <p className="text-body-sm text-ink-2">You cannot start the exam until the camera works.</p> : null}
          </div>
          <CameraPreview stream={stream} />
        </section>
      ) : null}

      {exam.step === "CONSENT" ? <Consent exam={exam} busy={busy} onAgree={async (agreed) => { const r = await post<MyOnlineExam>(`/exam/online/exams/${exam.examId}/consent`, { agreed }); if (r) setExam(r); }} /> : null}

      {exam.step === "WAIT" ? (
        <Banner tone="info" title={exam.stepLabel} icon="schedule">
          Your camera and the rules are done. Come back to this page when the exam opens, then press Start.
        </Banner>
      ) : null}

      {exam.step === "START" || exam.step === "CONTINUE" ? (
        <section className="grid gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex flex-col gap-3">
            <h2 className="text-h3 text-ink">{exam.step === "CONTINUE" ? "Carry on with your exam" : "You are ready to start"}</h2>
            {exam.step === "CONTINUE" && s ? (
              <p className="text-body-lg text-ink-2">{`You left the exam page. Your saved answers come back and the clock kept running: ${clock(s.secondsLeft)} left. Warnings so far: ${s.warnings} of ${exam.maxWarnings}.`}</p>
            ) : (
              <p className="text-body-lg text-ink-2">{`The clock starts when you press Start: ${exam.durationMinutes === 60 ? "1 hour" : `${exam.durationMinutes} minutes`}, or until the window closes. Stay on the exam page: after ${exam.maxWarnings} warnings your exam is submitted for review.`}</p>
            )}
            <div>
              <Button leadingIcon="play_arrow" size="lg" loading={busy} onClick={start}>
                {exam.step === "CONTINUE" ? "Carry on" : "Start the exam"}
              </Button>
            </div>
          </div>
          <CameraPreview stream={stream} />
        </section>
      ) : null}

      {exam.step === "CLOSED" ? (
        <Banner tone="warning" title="The exam window has closed">
          You did not start this exam in its window. Contact the ODeL office to ask about a make-up sitting.
        </Banner>
      ) : null}

      {exam.step === "DONE" && s ? <Submitted exam={exam} sitting={s} note={doneNote} /> : null}
    </div>
  );
}

function Steps({ step }: { step: MyOnlineExam["step"] }) {
  const order = ["CHECK", "CONSENT", "START", "DONE"];
  const at = step === "WAIT" || step === "CONTINUE" || step === "CLOSED" ? 2 : order.indexOf(step);
  const labels = ["Camera and browser", "The rules", "The exam", "Submitted"];
  return (
    <ol aria-label="Steps" className="flex flex-wrap gap-2">
      {labels.map((l, i) => (
        <li key={l} aria-current={i === at ? "step" : undefined} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-label-sm ${i < at ? "bg-success-subtle text-success-ink" : i === at ? "bg-brand text-white" : "bg-subtle text-ink-2"}`}>
          {i < at ? <Icon name="check" size={16} /> : <span>{i + 1}</span>} {l}
        </li>
      ))}
    </ol>
  );
}

function Consent({ exam, busy, onAgree }: { exam: MyOnlineExam; busy: boolean; onAgree: (agreed: boolean) => void }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <h2 className="text-h3 text-ink">The exam rules</h2>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-body-lg text-ink">
        <li>{`Your camera stays on. A photo of you is taken every ${exam.snapshotIntervalSeconds} seconds and kept for the exam officer.`}</li>
        <li>{`Stay on the exam page. Each time you switch tab, leave the window, copy or paste, you get a warning. After ${exam.maxWarnings} warnings your exam is submitted for review.`}</li>
        <li>Sit the exam on one device only. Opening it on a second device is refused and noted.</li>
        <li>Your answers save as you go. If your internet drops, come back to this page: your answers and the time left come back.</li>
        <li>The exam officer reviews flagged sittings. You are told the outcome in the app and by email.</li>
      </ul>
      <Checkbox label="I have read the rules and I agree to sit the exam with my camera on" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
      <div className="flex flex-wrap items-center gap-3">
        <Button loading={busy} onClick={() => onAgree(agreed)}>
          Agree and continue
        </Button>
        <span className="text-body-sm text-ink-2">If you cannot sit it from home, ask the ODeL office for a seat at your centre.</span>
      </div>
    </section>
  );
}

function Submitted({ exam, sitting, note }: { exam: MyOnlineExam; sitting: MySitting; note: string | null }) {
  const tone = sitting.result === "CLEARED" || sitting.result === "PANEL_CLEARED" || sitting.result === "NONE" ? "success" : sitting.result === "PENDING" ? "info" : "warning";
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex size-12 items-center justify-center rounded-full bg-success-subtle">
          <Icon name="check_circle" size={24} className="text-success" />
        </span>
        <div className="flex flex-col">
          <h2 className="text-h3 text-ink">Your exam is submitted</h2>
          <p className="text-body text-ink-2">{`${exam.course.code} · submitted ${timeLabel(sitting.submittedAt)}`}</p>
        </div>
      </div>
      {note ? <Banner tone="warning" title={note} /> : null}
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col rounded-md bg-subtle p-3">
          <dt className="text-body-sm text-ink-2">Receipt</dt>
          <dd className="font-mono text-h4 text-ink">{sitting.receipt ?? "–"}</dd>
        </div>
        <div className="flex flex-col rounded-md bg-subtle p-3">
          <dt className="text-body-sm text-ink-2">Review</dt>
          <dd className="text-label-lg text-ink">{sitting.resultLabel ?? "Submitted"}</dd>
        </div>
      </dl>
      {sitting.resultNote ? (
        <Banner tone={tone} title={sitting.resultLabel ?? "The review"}>
          {sitting.resultNote}
        </Banner>
      ) : sitting.result === "PENDING" ? (
        <p className="text-body text-ink-2">The exam officer looks at flagged sittings within 5 working days. You are told the outcome in the app and by email. Your score waits until then.</p>
      ) : null}
      <div>
        <ButtonLink href="/exams" variant="secondary">
          Back to my exams
        </ButtonLink>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the exam itself (PX-04)

const PAGE = 20;

function ExamRunner({ exam, started, stream, onDone }: { exam: MyOnlineExam; started: Started; stream: MediaStream | null; onDone: (s: MySitting, note: string | null) => void }) {
  const sittingId = started.sitting.id;
  const qs = started.questions;
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => Object.fromEntries(started.answers.map((a) => [a.questionId, a])));
  const [index, setIndex] = useState(0);
  const [endsAt] = useState(() => Date.now() + started.sitting.secondsLeft * 1000);
  const [left, setLeft] = useState(started.sitting.secondsLeft);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveProblem, setSaveProblem] = useState(false);
  const [warning, setWarning] = useState<WarningReply | null>(started.sitting.warnings ? { warnings: started.sitting.warnings, maxWarnings: exam.maxWarnings, warningsLeft: started.sitting.warningsLeft, submitted: false, message: `You have ${started.sitting.warnings} warning${started.sitting.warnings === 1 ? "" : "s"} of ${exam.maxWarnings}. Stay on the exam page.` } : null);
  const [photoProblem, setPhotoProblem] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const dirty = useRef(false);
  const answersRef = useRef(answers);
  const away = useRef(false);
  const over = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
  }, [stream]);

  const list = () => Object.values(answersRef.current);

  const save = useCallback(async () => {
    if (!dirty.current || over.current) return;
    dirty.current = false;
    const r = await api<{ answers: number; savedAt: string }>("PUT", `/exam/online/sittings/${sittingId}/answers`, { answers: list() });
    if (r.ok) {
      setSavedAt(r.data.savedAt);
      setSaveProblem(false);
    } else if (r.error.error === "time_up" || r.error.error === "already_submitted") {
      over.current = true;
      const s = await api<MySitting>("GET", `/exam/online/sittings/${sittingId}`);
      if (s.ok) onDone(s.data, r.error.message ?? null);
    } else {
      dirty.current = true;
      setSaveProblem(true);
    }
  }, [sittingId, onDone]);

  const submit = useCallback(
    async (note: string | null) => {
      if (over.current) return;
      setSubmitting(true);
      const r = await api<MySitting>("POST", `/exam/online/sittings/${sittingId}/submit`, { answers: list() });
      setSubmitting(false);
      if (r.ok) {
        over.current = true;
        onDone(r.data, note);
      } else if (r.error.error === "time_up" || r.error.error === "already_submitted") {
        over.current = true;
        const s = await api<MySitting>("GET", `/exam/online/sittings/${sittingId}`);
        if (s.ok) onDone(s.data, r.error.message ?? note);
      } else setSaveProblem(true);
    },
    [sittingId, onDone],
  );

  // the clock, from secondsLeft; at zero the answers go in
  useEffect(() => {
    const t = window.setInterval(() => {
      const s = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setLeft(s);
      if (s === 0 && !over.current) {
        window.clearInterval(t);
        void submit("Time is up. Your exam was submitted with the answers you had saved.");
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [endsAt, submit]);

  // autosave every 5 seconds when something changed
  useEffect(() => {
    const t = window.setInterval(() => void save(), 5000);
    return () => window.clearInterval(t);
  }, [save]);

  // one event each time she leaves the page (a tab switch, not also the blur it causes); copy and paste
  useEffect(() => {
    const send = async (type: string) => {
      if (over.current) return;
      const r = await api<WarningReply>("POST", `/exam/online/sittings/${sittingId}/events`, { type, at: new Date().toISOString(), detail: null });
      if (!r.ok) return;
      if (["TAB_SWITCH", "BLUR", "COPY", "PASTE"].includes(type)) setWarning(r.data);
      if (r.data.submitted) {
        over.current = true;
        const s = await api<MySitting>("GET", `/exam/online/sittings/${sittingId}`);
        if (s.ok) onDone(s.data, r.data.message);
      }
    };
    const leave = (type: string) => {
      if (away.current) return;
      away.current = true;
      void send(type);
    };
    const back = () => {
      if (document.visibilityState === "visible" && document.hasFocus()) away.current = false;
    };
    const onVisibility = () => (document.visibilityState === "hidden" ? leave("TAB_SWITCH") : back());
    const onBlur = () => window.setTimeout(() => (document.visibilityState === "hidden" ? leave("TAB_SWITCH") : leave("BLUR")), 300);
    const onCopy = () => void send("COPY");
    const onPaste = () => void send("PASTE");
    const onOffline = () => void send("OFFLINE");
    const onOnline = () => {
      void send("ONLINE");
      dirty.current = true;
      void save();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", back);
    document.addEventListener("copy", onCopy);
    document.addEventListener("paste", onPaste);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", back);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("paste", onPaste);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [sittingId, onDone, save]);

  // a photo every snapshotIntervalSeconds: upload link → PUT to storage → confirm
  useEffect(() => {
    const take = async () => {
      const v = videoRef.current;
      if (over.current || !v || !v.videoWidth) {
        if (!over.current) setPhotoProblem(true);
        return;
      }
      const c = document.createElement("canvas");
      c.width = 320;
      c.height = 240;
      c.getContext("2d")?.drawImage(v, 0, 0, 320, 240);
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.7));
      if (!blob) return;
      const takenAt = new Date().toISOString();
      const link = await api<SnapshotLink>("POST", `/exam/online/sittings/${sittingId}/snapshots/upload-link`, { contentType: "image/jpeg", size: blob.size });
      if (!link.ok) return setPhotoProblem(true);
      try {
        const put = await fetch(link.data.url, { method: link.data.method || "PUT", headers: link.data.headers, body: blob });
        if (!put.ok) throw new Error(String(put.status));
      } catch {
        return setPhotoProblem(true);
      }
      const ok = await api<MySitting>("POST", `/exam/online/sittings/${sittingId}/snapshots`, { key: link.data.key, takenAt });
      setPhotoProblem(!ok.ok);
    };
    const first = window.setTimeout(() => void take(), 2000);
    const t = window.setInterval(() => void take(), started.snapshotIntervalSeconds * 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
    };
  }, [sittingId, started.snapshotIntervalSeconds]);

  const q = qs[index];
  const chosen = (qid: string) => answers[qid]?.optionIds ?? [];
  const answered = (qid: string) => (answers[qid]?.optionIds?.length ?? 0) > 0 || !!answers[qid]?.text?.trim();
  const unanswered = qs.filter((x) => !answered(x.questionId)).map((x) => x.number);
  const pick = (optionId: string) => {
    const many = q.type === "MULTIPLE" || (q.choose ?? 1) > 1;
    const now = chosen(q.questionId);
    const next = many ? (now.includes(optionId) ? now.filter((o) => o !== optionId) : [...now, optionId]) : [optionId];
    dirty.current = true;
    setAnswers((a) => ({ ...a, [q.questionId]: { questionId: q.questionId, optionIds: next, text: null } }));
  };
  const firstOnPage = Math.floor(index / PAGE) * PAGE;
  const low = left <= 300;

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-canvas">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3 sm:px-6">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-label-lg text-ink">{`${exam.course.code} · ${exam.course.title}`}</span>
          <span className="text-body-sm text-ink-2" aria-live="polite">{saveProblem ? "Not saved: check your connection" : savedAt ? `Saved ${timeLabel(savedAt)}` : "Answers save as you go"}</span>
        </div>
        <span className="inline-flex items-center gap-2">
          <Badge tone={warning?.warnings ? "warning" : "neutral"}>{`Warnings ${warning?.warnings ?? 0} of ${exam.maxWarnings}`}</Badge>
          <span role="timer" aria-label={`Time left ${clock(left)}`} className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 font-mono text-h4 ${low ? "bg-danger-subtle text-danger" : "bg-subtle text-ink"}`}>
            <Icon name="timer" size={20} />
            {clock(left)}
          </span>
        </span>
      </header>
      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <main className="flex flex-col gap-4">
          {warning?.warnings ? (
            <Banner tone="warning" title={`Warning ${warning.warnings} of ${warning.maxWarnings}`}>
              {warning.message}
            </Banner>
          ) : null}
          {photoProblem ? (
            <Banner tone="warning" title="Your camera photo did not send">
              Keep your face in view and your camera on. The next photo is taken in {started.snapshotIntervalSeconds} seconds.
            </Banner>
          ) : null}
          <section aria-labelledby="q-title" className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
            <p className="text-body-sm text-ink-2">{`Question ${q.number} of ${qs.length} · ${q.marks} mark${q.marks === 1 ? "" : "s"}`}</p>
            <h2 id="q-title" className="text-h4 text-ink">
              {q.text}
            </h2>
            {q.type === "THEORY" ? (
              <textarea
                aria-label={`Answer to question ${q.number}`}
                className="min-h-40 w-full rounded-md border border-line-strong bg-surface p-3 text-body-lg"
                value={answers[q.questionId]?.text ?? ""}
                onChange={(e) => {
                  dirty.current = true;
                  const text = e.target.value;
                  setAnswers((a) => ({ ...a, [q.questionId]: { questionId: q.questionId, optionIds: null, text } }));
                }}
              />
            ) : (
              <div role={q.type === "MULTIPLE" ? "group" : "radiogroup"} aria-labelledby="q-title" className="flex flex-col gap-2">
                {(q.options ?? []).map((o) => {
                  const on = chosen(q.questionId).includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      role={q.type === "MULTIPLE" ? "checkbox" : "radio"}
                      aria-checked={on}
                      onClick={() => pick(o.id)}
                      className={`flex min-h-12 items-center gap-3 rounded-md border px-4 py-3 text-left text-body-lg ${on ? "border-2 border-brand bg-brand-subtle" : "border-line-strong bg-surface hover:bg-subtle"}`}
                    >
                      <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-label ${on ? "bg-brand text-white" : "bg-subtle text-ink"}`}>{o.label}</span>
                      <span className="text-ink">{o.text}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <Button variant="secondary" leadingIcon="chevron_left" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
                Previous
              </Button>
              {index < qs.length - 1 ? (
                <Button trailingIcon="chevron_right" onClick={() => setIndex((i) => i + 1)}>
                  Next
                </Button>
              ) : (
                <Button leadingIcon="send" onClick={() => { void save(); setConfirm(true); }}>
                  Submit exam
                </Button>
              )}
            </div>
          </section>
        </main>
        <aside className="flex flex-col gap-4">
          <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3">
            <video ref={videoRef} autoPlay muted playsInline aria-label="Your camera" className="aspect-[4/3] w-full rounded-md bg-inverse object-cover" />
            <span className="inline-flex items-center gap-1 text-body-sm text-ink-2">
              <Icon name="photo_camera" size={16} /> {`A photo every ${started.snapshotIntervalSeconds} seconds`}
            </span>
          </section>
          <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-3">
            <h2 className="text-label text-ink">{`Questions ${firstOnPage + 1}–${Math.min(qs.length, firstOnPage + PAGE)} of ${qs.length}`}</h2>
            <ol className="grid grid-cols-5 gap-2">
              {qs.slice(firstOnPage, firstOnPage + PAGE).map((x, i) => (
                <li key={x.questionId}>
                  <button
                    type="button"
                    aria-label={`Question ${x.number}${answered(x.questionId) ? ", answered" : ""}`}
                    aria-current={firstOnPage + i === index ? "true" : undefined}
                    onClick={() => setIndex(firstOnPage + i)}
                    className={`flex h-10 w-full items-center justify-center rounded-md text-label ${firstOnPage + i === index ? "bg-brand text-white" : answered(x.questionId) ? "bg-success-subtle text-success-ink" : "border border-line-strong bg-surface text-ink"}`}
                  >
                    {x.number}
                  </button>
                </li>
              ))}
            </ol>
            {qs.length > PAGE ? (
              <div className="flex justify-between">
                <Button size="sm" variant="ghost" disabled={firstOnPage === 0} onClick={() => setIndex(firstOnPage - PAGE)}>
                  Earlier
                </Button>
                <Button size="sm" variant="ghost" disabled={firstOnPage + PAGE >= qs.length} onClick={() => setIndex(firstOnPage + PAGE)}>
                  {`Show ${firstOnPage + PAGE + 1}–${Math.min(qs.length, firstOnPage + 2 * PAGE)}`}
                </Button>
              </div>
            ) : null}
            <p className="text-body-sm text-ink-2">{`${qs.length - unanswered.length} of ${qs.length} answered`}</p>
          </section>
        </aside>
      </div>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Submit the exam?"
        icon="send"
        iconClassName="text-brand"
        alert
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Go back to the questions
            </Button>
            <Button loading={submitting} onClick={() => void submit(null)}>
              Submit now
            </Button>
          </>
        }
      >
        <p className="text-body-lg text-ink-2">
          {unanswered.length
            ? `${unanswered.length} question${unanswered.length === 1 ? " is" : "s are"} unanswered: ${unanswered.join(", ")}. You have ${clock(left)} left. Once you submit, you cannot change your answers.`
            : `Every question is answered. You have ${clock(left)} left. Once you submit, you cannot change your answers.`}
        </p>
      </Dialog>
    </div>
  );
}

/** PX entry on the Exams page: her online exams and what to do next. */
export function OnlineExamCards({ items }: { items: MyOnlineExam[] }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="online-h" className="flex flex-col gap-3">
      <h2 id="online-h" className="text-h4 text-ink">
        Online exams (from home)
      </h2>
      <ul className="flex flex-col gap-3">
        {items.map((x) => (
          <li key={x.examId} className="flex flex-col gap-2 rounded-lg border-2 border-brand bg-surface p-4 sm:flex-row sm:items-center">
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-label-lg text-ink">
                <span className="font-mono">{x.course.code}</span> · {x.course.title}
              </span>
              <span className="flex items-center gap-2 text-body text-ink-2">
                <Icon name="videocam" size={20} className="text-icon-2" /> {`${x.windowLabel} · online, proctored`}
              </span>
              <span className="text-body-sm text-ink-2">{x.sitting?.resultLabel ?? x.stepLabel}</span>
            </span>
            <Link href={`/exams/online/${x.examId}`} className="inline-flex h-12 items-center justify-center rounded-md bg-brand px-4 text-label text-white hover:brightness-110 md:h-10">
              {x.step === "DONE" ? "See the result" : x.step === "CONTINUE" ? "Carry on" : x.step === "CLOSED" ? "Details" : "Open"}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
