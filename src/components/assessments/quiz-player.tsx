"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, messageOf } from "@/lib/api/client";
import { hardNavigate } from "@/lib/navigate";
import { TYPE_LABEL, clock, marks } from "@/lib/b8";
import type { AttemptResult, AttemptStarted } from "@/lib/types-b8";
import { cn } from "@/lib/cn";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";

type SaveState = "idle" | "saving" | "saved" | "waiting";

/**
 * AS-03 … AS-06 the quiz player, E-35 … E-39. The server keeps the clock: the timer shows its `secondsLeft` and only counts
 * down between answers from the server (each save and a check every 30 seconds set it again). Every answer is saved on its
 * own as it is given; one that cannot be sent waits and is sent again when the connection is back. Opening the quiz again
 * resumes the same attempt. If it is opened in another tab or device, this one stops with "Resume here" (409 attempt_moved).
 * When time runs out, the saved answers are submitted and the result opens.
 */
export function QuizPlayer({ assessmentId, title, courseCode }: { assessmentId: string; title: string; courseCode: string }) {
  const [attempt, setAttempt] = useState<AttemptStarted | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [flagged, setFlagged] = useState<string[]>([]);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [moved, setMoved] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [resumedNote, setResumedNote] = useState(false);

  const token = useRef<string>("");
  const deadline = useRef<number>(0);
  const pending = useRef<Record<string, string | null>>({});
  const typingTimer = useRef<number | null>(null);
  const finished = useRef(false);
  // while the attempt is open elsewhere, waiting answers stay here until "Resume here"
  const movedAway = useRef(false);

  /** The server said how many seconds are left: count down from there. */
  const syncClock = useCallback((secondsLeft: number) => {
    deadline.current = Date.now() + secondsLeft * 1000;
    setSeconds(secondsLeft);
  }, []);

  const openResult = useCallback((attemptId: string, timeUp: boolean) => {
    finished.current = true;
    hardNavigate(`/assessments/attempts/${attemptId}${timeUp ? "?timeUp=1" : ""}`);
  }, []);

  const start = useCallback(async () => {
    const r = await api<AttemptStarted>("POST", `/assessments/me/${assessmentId}/attempts`);
    if (!r.ok) {
      setStartError(messageOf(r.error, "We could not open the quiz. Check your connection and try again."));
      return;
    }
    token.current = r.data.token;
    movedAway.current = false;
    setAttempt(r.data);
    setAnswers({ ...r.data.answers });
    setMoved(false);
    setResumedNote(r.status === 200 && Object.keys(r.data.answers).length > 0);
    syncClock(r.data.secondsLeft);
  }, [assessmentId, syncClock]);

  useEffect(() => {
    // the first open: a new attempt (201) or the one in progress resumed (200)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void start();
  }, [start]);

  /** Sends the answers that are waiting, one by one. */
  const flush = useCallback(async () => {
    if (!attempt || finished.current || movedAway.current) return;
    const ids = Object.keys(pending.current);
    if (!ids.length) return;
    setSaveState("saving");
    for (const questionId of ids) {
      const answer = pending.current[questionId];
      const r = await api<{ savedAt: string; secondsLeft: number }>("PUT", `/assessments/me/attempts/${attempt.attemptId}/answers/${questionId}`, { token: token.current, answer });
      if (r.ok) {
        if (pending.current[questionId] === answer) delete pending.current[questionId];
        syncClock(r.data.secondsLeft);
        continue;
      }
      if (r.error.error === "attempt_moved") {
        movedAway.current = true;
        setMoved(true);
        setSaveState("idle");
        return;
      }
      if (r.error.error === "time_up") {
        openResult(attempt.attemptId, true);
        return;
      }
      // no connection (or the server is busy): keep it and try again
      setSaveState("waiting");
      return;
    }
    setSaveState("saved");
  }, [attempt, openResult, syncClock]);

  function answer(questionId: string, value: string | null, typed = false) {
    setAnswers((now) => {
      const next = { ...now };
      if (value == null || value === "") delete next[questionId];
      else next[questionId] = value;
      return next;
    });
    pending.current[questionId] = value === "" ? null : value;
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    if (typed) typingTimer.current = window.setTimeout(() => void flush(), 800);
    else void flush();
  }

  // the countdown between server answers, the retry of waiting answers, and a check of the server's clock
  useEffect(() => {
    if (!attempt) return;
    const tick = window.setInterval(() => setSeconds(Math.max(0, Math.round((deadline.current - Date.now()) / 1000))), 1000);
    const retry = window.setInterval(() => {
      if (Object.keys(pending.current).length) void flush();
    }, 5000);
    const check = window.setInterval(async () => {
      const r = await api<AttemptResult>("GET", `/assessments/me/attempts/${attempt.attemptId}`);
      if (!r.ok) return;
      if (r.data.status === "SUBMITTED") openResult(attempt.attemptId, true);
      else if (r.data.secondsLeft != null) syncClock(r.data.secondsLeft);
    }, 30_000);
    const online = () => void flush();
    window.addEventListener("online", online);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(retry);
      window.clearInterval(check);
      window.removeEventListener("online", online);
    };
  }, [attempt, flush, openResult, syncClock]);

  const submit = useCallback(
    async (timeUp: boolean) => {
      if (!attempt || finished.current) return;
      setSubmitting(true);
      setSubmitError(null);
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      await flush();
      const r = await api<AttemptResult>("POST", `/assessments/me/attempts/${attempt.attemptId}/submit`, { token: token.current });
      setSubmitting(false);
      if (r.ok || r.error.error === "time_up") {
        openResult(attempt.attemptId, timeUp || (!r.ok && r.error.error === "time_up"));
        return;
      }
      if (r.error.error === "attempt_moved") {
        movedAway.current = true;
        setMoved(true);
        return;
      }
      setSubmitError(messageOf(r.error, "We could not submit. Check your connection and press Submit again; your answers are saved."));
    },
    [attempt, flush, openResult],
  );

  // time is up: the saved answers are submitted (the server would do it anyway within 30 seconds)
  useEffect(() => {
    if (attempt && seconds === 0 && !finished.current && !moved) {
      void submit(true);
    }
  }, [attempt, seconds, moved, submit]);

  if (startError) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-4 py-8">
        <h1 className="text-h2 text-ink">{title}</h1>
        <Banner tone="warning" title={startError} />
        <ButtonLink href={`/assessments/${assessmentId}`} variant="secondary">
          Back to the quiz
        </ButtonLink>
      </main>
    );
  }
  if (!attempt) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-6 text-body text-ink-2" aria-busy="true">
        <Icon name="progress_activity" className="spin mr-2" /> Opening the quiz…
      </main>
    );
  }

  const questions = attempt.questions;
  const q = questions[index];
  const answered = questions.filter((x) => answers[x.id] != null).length;
  const low = seconds != null && seconds <= 60;
  const isFlagged = flagged.includes(q.id);

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface px-4 py-2 sm:px-8">
        <div className="min-w-0 flex-1">
          <p className="truncate text-label-lg text-ink">{title}</p>
          <p className="text-body-sm text-ink-2">{`${courseCode} · question ${index + 1} of ${questions.length} · attempt ${attempt.number}`}</p>
        </div>
        <div role="timer" aria-live="off" aria-label="Time left" className={cn("flex items-center gap-1 rounded-full px-3 py-1.5 font-mono text-h4 tabular-nums", low ? "bg-danger-subtle text-danger" : "bg-brand-subtle text-brand")}>
          <Icon name="timer" />
          {seconds != null ? clock(seconds) : "--:--"}
        </div>
        <Link href={`/assessments/${assessmentId}`} className="hidden items-center gap-1 text-label text-brand hover:underline sm:inline-flex" onClick={() => void flush()}>
          <Icon name="close" /> Save and close
        </Link>
      </header>

      <main id="main" className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="flex min-w-0 flex-col gap-4" aria-labelledby="question-text">
          {resumedNote ? <Banner tone="info" title={`Welcome back · ${answered} answer${answered === 1 ? " is" : "s are"} saved`}>Carry on where you stopped. The timer kept running.</Banner> : null}
          {saveState === "waiting" ? <Banner tone="offline" title="Not saved yet: no connection">Keep going. Your answers are sent as soon as the connection is back.</Banner> : null}
          {low ? <Banner tone="warning" title="Less than a minute left">Your saved answers are submitted when time runs out.</Banner> : null}
          <p className="text-label-sm tracking-wide text-ink-2 uppercase">{`${TYPE_LABEL[q.type]} · ${marks(q.marks)} mark${q.marks === 1 ? "" : "s"}`}</p>
          <h1 id="question-text" className="text-h3 whitespace-pre-wrap text-ink">
            {q.text}
          </h1>
          {q.type === "MCQ" || q.type === "TRUE_FALSE" ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="sr-only">Your answer</legend>
              {(q.type === "MCQ" ? (q.options ?? []).map((o, i) => [String(i), o] as const) : ([["true", "True"], ["false", "False"]] as const)).map(([value, label], i) => (
                <label key={value} className={cn("flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border-2 bg-surface px-4 py-3 text-body-lg", answers[q.id] === value ? "border-brand bg-brand-subtle" : "border-line hover:border-line-strong")}>
                  <input type="radio" name={`q-${q.id}`} className="size-5 shrink-0 accent-[var(--brand)]" checked={answers[q.id] === value} onChange={() => answer(q.id, value)} />
                  {q.type === "MCQ" ? <span className="font-mono text-label text-ink-2">{String.fromCharCode(65 + i)}</span> : null}
                  <span className="text-ink">{label}</span>
                </label>
              ))}
            </fieldset>
          ) : (
            <div className="flex flex-col gap-1">
              <label htmlFor={`answer-${q.id}`} className="text-label text-ink">
                Your answer
              </label>
              {q.type === "FILL_IN" ? (
                <input id={`answer-${q.id}`} aria-describedby={`hint-${q.id}`} key={`${q.id}-${attempt.token}`} defaultValue={answers[q.id] ?? ""} onChange={(e) => answer(q.id, e.target.value, true)} onBlur={() => void flush()} autoComplete="off" autoCapitalize="off" spellCheck={false} className="h-12 rounded-md border border-line-strong bg-surface px-3.5 text-body-lg outline-none focus:outline-2 focus:outline-focus" />
              ) : (
                <textarea id={`answer-${q.id}`} aria-describedby={`hint-${q.id}`} key={`${q.id}-${attempt.token}`} defaultValue={answers[q.id] ?? ""} onChange={(e) => answer(q.id, e.target.value, true)} onBlur={() => void flush()} rows={6} className="rounded-md border border-line-strong bg-surface px-3.5 py-3 text-body-lg outline-none focus:outline-2 focus:outline-focus" />
              )}
              <span id={`hint-${q.id}`} className="text-body-sm text-ink-2">{q.type === "FILL_IN" ? "One or two words. Capital letters do not matter. Spelling must match one of the accepted answers." : "Write in full sentences. Your lecturer marks this by hand."}</span>
            </div>
          )}
          <p className="flex items-center gap-1 text-body-sm text-ink-2" role="status">
            {saveState === "saving" ? (
              <>
                <Icon name="sync" size={16} /> Saving…
              </>
            ) : saveState === "saved" ? (
              <>
                <Icon name="check_circle" size={16} className="text-success" /> Saved
              </>
            ) : null}
          </p>
          <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <Button variant="ghost" leadingIcon="arrow_back" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              Previous
            </Button>
            <Button variant="ghost" leadingIcon="flag" onClick={() => setFlagged(isFlagged ? flagged.filter((x) => x !== q.id) : [...flagged, q.id])} aria-pressed={isFlagged}>
              {isFlagged ? "Flagged" : "Flag for review"}
            </Button>
            <span className="flex-1" />
            {index < questions.length - 1 ? (
              <Button trailingIcon="arrow_forward" onClick={() => setIndex(index + 1)}>
                Next question
              </Button>
            ) : (
              <Button leadingIcon="send" onClick={() => setConfirmSubmit(true)}>
                Submit quiz
              </Button>
            )}
          </div>
        </section>

        <aside className="flex flex-col gap-3 self-start rounded-lg border border-line bg-surface p-4 lg:sticky lg:top-20" aria-label="Questions">
          <p className="text-label-sm tracking-wide text-ink-2 uppercase">{`Questions · ${answered} of ${questions.length} answered`}</p>
          <ol className="grid grid-cols-5 gap-2">
            {questions.map((x, i) => {
              const done = answers[x.id] != null;
              const flag = flagged.includes(x.id);
              return (
                <li key={x.id}>
                  <button
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`Question ${i + 1}${done ? ", answered" : ", not answered"}${flag ? ", flagged" : ""}`}
                    aria-current={i === index ? "step" : undefined}
                    className={cn(
                      "relative flex h-12 w-full items-center justify-center rounded-md border-2 font-mono text-label",
                      flag ? "border-warning bg-warning-subtle text-warning-ink" : done ? "border-brand bg-brand text-white" : "border-line bg-surface text-ink",
                      i === index && "outline-2 outline-offset-2 outline-brand",
                    )}
                  >
                    {i + 1}
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="text-body-sm text-ink-2">You can come back to any question until you submit.</p>
          <Button variant="secondary" block onClick={() => setConfirmSubmit(true)}>
            Submit quiz
          </Button>
          <Link href={`/assessments/${assessmentId}`} className="inline-flex min-h-12 items-center justify-center gap-1 text-label text-brand hover:underline sm:hidden" onClick={() => void flush()}>
            Save and close
          </Link>
        </aside>
      </main>

      <Dialog
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        icon="send"
        iconClassName="text-brand"
        title="Submit your answers?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirmSubmit(false)}>
              Keep working
            </Button>
            <Button loading={submitting} onClick={() => void submit(false)}>
              Submit
            </Button>
          </>
        }
      >
        {answered < questions.length ? `${questions.length - answered} question${questions.length - answered === 1 ? " is" : "s are"} not answered. ` : "You have answered every question. "}
        {flagged.length ? `${flagged.length} flagged for review. ` : ""}
        After submitting you cannot change your answers.
        {submitError ? <span className="mt-2 block text-danger">{submitError}</span> : null}
      </Dialog>

      <Dialog open={moved} onClose={() => undefined} dismissible={false} alert icon="devices" title="This quiz is open somewhere else" actions={<Button onClick={() => void start()}>Resume here</Button>}>
        This quiz is open in another tab or device. Carry on there, or press Resume here. Your saved answers come with you; the timer has not stopped.
      </Dialog>
    </div>
  );
}
