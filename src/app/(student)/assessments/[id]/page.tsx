import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { fileSize, lagosLabel, marks } from "@/lib/b8";
import type { MyAssessment } from "@/lib/types-b8";
import { AskForMoreTime, Feedback, SubmitWork } from "@/components/assessments/student-assignment";
import { StudentFrame } from "@/components/student/home";
import { RetryButton } from "@/components/states/retry-button";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/nav-bits";
import { PageState } from "@/components/ui/page-state";

export const metadata: Metadata = { title: "Assessment" };

function Quiz({ a }: { a: MyAssessment }) {
  const q = a.quiz!;
  const last = q.attempts[q.attempts.length - 1];
  const nextNumber = q.attemptsUsed + 1;
  return (
    <>
      <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
        <ul className="grid gap-3 sm:grid-cols-3">
          <li className="flex items-center gap-2 text-body text-ink">
            <Icon name="timer" className="text-brand" />
            {q.timeLimitMinutes ? `${q.timeLimitMinutes} minutes once you start` : "No time limit"}
          </li>
          <li className="flex items-center gap-2 text-body text-ink">
            <Icon name="replay" className="text-brand" />
            {`${q.attemptsUsed} of ${q.attemptLimit} attempt${q.attemptLimit === 1 ? "" : "s"} used · your best counts`}
          </li>
          <li className="flex items-center gap-2 text-body text-ink">
            <Icon name="event" className="text-brand" />
            {`Closes ${a.closesAtLabel ?? lagosLabel(a.closesAt)}`}
          </li>
        </ul>
        {a.instructions ? <p className="whitespace-pre-wrap text-body-lg text-ink">{a.instructions}</p> : null}
        <p className="text-body-sm text-ink-2">Every answer saves as you give it. If your connection drops, open the quiz again to carry on where you stopped; the timer keeps running on our side.</p>
        {q.activeAttemptId ? (
          <ButtonLink href={`/assessments/${a.id}/quiz`} leadingIcon="play_arrow" block>
            Resume your attempt
          </ButtonLink>
        ) : q.canStart ? (
          <ButtonLink href={`/assessments/${a.id}/quiz`} leadingIcon="play_arrow" block>
            {`Start attempt ${nextNumber} of ${q.attemptLimit}`}
          </ButtonLink>
        ) : (
          <Banner tone={q.attemptsUsed ? "info" : "warning"} title={q.cannotStartReason ?? "You cannot start this quiz now."} />
        )}
      </section>
      {q.attempts.length ? (
        <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:p-6">
          <h2 className="text-h4 text-ink">Your attempts</h2>
          <ul className="flex flex-col divide-y divide-line">
            {q.attempts.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="flex-1 text-body text-ink">{`Attempt ${t.number}${t.submittedAt ? ` · ${lagosLabel(t.submittedAt)}` : ""}`}</span>
                <span className="font-mono text-label text-ink">{t.score != null ? `${marks(t.score)} of ${marks(a.totalMarks)}${t.toMark ? " so far" : ""}` : "Result later"}</span>
                {t.toMark ? <Badge tone="info">{`${t.toMark} short answer${t.toMark === 1 ? "" : "s"} being marked`}</Badge> : null}
                <TextLink href={`/assessments/attempts/${t.id}`}>See result</TextLink>
              </li>
            ))}
          </ul>
          {last && q.canStart && !q.activeAttemptId ? <p className="text-body-sm text-ink-2">{`${q.attemptLimit - q.attemptsUsed} attempt${q.attemptLimit - q.attemptsUsed === 1 ? "" : "s"} left.`}</p> : null}
        </section>
      ) : null}
    </>
  );
}

/** The time this page is drawn on the server (for "late" and "can still ask for more time"). */
function serverNow() {
  return Date.now();
}

function Assignment({ a }: { a: MyAssessment }) {
  const as = a.assignment!;
  const sub = as.submission;
  const ext = as.extension;
  const now = serverNow();
  const pastDue = Date.parse(as.dueAt) < now;
  const canAsk = !sub && !as.canSubmit && ext?.status !== "REQUESTED" && Date.parse(as.dueAt) + 7 * 86_400_000 > now;
  return (
    <>
      <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
        <p className="flex flex-wrap items-center gap-2 text-body-lg text-ink">
          <Icon name="event" className="text-brand" />
          {`Due ${as.dueAtLabel ?? lagosLabel(as.dueAt)}`}
          {ext?.status === "APPROVED" ? <Badge tone="success">More time given</Badge> : null}
        </p>
        <p className="text-body-sm text-ink-2">{as.lateRule === "ACCEPT" ? `Late work is accepted until ${lagosLabel(as.lateClosesAt)}${as.latePenaltyPercent ? `, with ${as.latePenaltyPercent}% of the marks taken off` : ""}.` : "Nothing is accepted after the due time."}</p>
        {a.instructions ? <p className="whitespace-pre-wrap text-body-lg text-ink">{a.instructions}</p> : null}
        {as.brief ? (
          <a href={as.brief.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-md border border-line p-3 hover:border-brand">
            <Icon name="picture_as_pdf" className="text-danger" />
            <span className="flex-1 text-label text-ink">{`Brief and marking guide · ${as.brief.fileName}`}</span>
            <Icon name="open_in_new" className="text-icon-2" />
          </a>
        ) : null}
        {as.rubric.length ? (
          <div className="flex flex-col gap-1">
            <h2 className="text-label text-ink">{`How it is marked (${marks(a.totalMarks)} marks)`}</h2>
            <ul className="flex flex-col text-body text-ink-2">
              {as.rubric.map((r) => (
                <li key={r.title} className="flex gap-2">
                  <span className="flex-1">{r.title}</span>
                  <span className="font-mono">{marks(r.maxMarks)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      {sub ? (
        <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:p-6">
          <h2 className="flex items-center gap-2 text-h4 text-ink">
            <Icon name="check_circle" className="text-success" />
            {sub.status === "RELEASED" ? "Marked" : "Submitted · being marked"}
          </h2>
          <p className="text-body text-ink">{`${sub.fileName} · ${fileSize(sub.sizeBytes)}`}</p>
          <p className="text-body-sm text-ink-2">{`${sub.submittedAtLabel ?? lagosLabel(sub.submittedAt)} · receipt `}<span className="font-mono text-ink">{sub.receiptCode}</span>{sub.version > 1 ? ` · version ${sub.version}` : ""}{sub.late ? " · handed in late" : ""}</p>
          {sub.status !== "RELEASED" ? <p className="text-body-sm text-ink-2">Your mark and feedback appear here when your lecturer releases them. We will email you.</p> : null}
        </section>
      ) : null}
      <Feedback a={a} />
      {ext?.status === "REQUESTED" ? <Banner tone="info" title="You asked for more time">{`Waiting for your lecturer${ext.askedFor ? ` · you asked for ${ext.askedFor}` : ""}. We will email you the answer.`}</Banner> : null}
      {ext?.status === "APPROVED" && ext.newDueAt ? <Banner tone="success" title={`More time given · new due time ${ext.newDueAtLabel ?? lagosLabel(ext.newDueAt)}`}>{ext.note}</Banner> : null}
      {ext?.status === "DECLINED" ? <Banner tone="warning" title="Your request for more time was declined">{ext.note ?? "Hand in what you have if late work is still accepted."}</Banner> : null}
      {as.canSubmit && sub?.status !== "RELEASED" ? <SubmitWork a={a} late={!sub && pastDue} /> : null}
      {!as.canSubmit && !sub ? (
        <Banner tone="danger" title="Closed · not submitted">
          {as.cannotSubmitReason ?? "This assignment no longer takes work."}
        </Banner>
      ) : null}
      {!as.canSubmit && sub && sub.status !== "RELEASED" && as.cannotSubmitReason ? <p className="text-body-sm text-ink-2">{as.cannotSubmitReason}</p> : null}
      {canAsk ? <AskForMoreTime a={a} /> : null}
    </>
  );
}

/** AS-02 / AS-02b quiz intro, E-36b closed not attempted; AS-08 brief, AS-09 … AS-13 upload and receipt, E-40 … E-44 late and closed, AS-14 / AS-15 more time, AS-16 feedback. */
export default async function MyAssessmentPage({ params }: PageProps<"/assessments/[id]">) {
  const s = await requireStudent();
  const { id } = await params;
  const r = await apiGet<MyAssessment>(`/assessments/me/${id}`);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="assessments" title="Assessments">
      <TextLink href="/assessments" className="-mb-3 w-fit text-body-sm">
        ← Assessments
      </TextLink>
      {!r.ok ? (
        <section className="rounded-lg border border-line bg-surface">
          {r.status === 403 || r.status === 404 ? (
            <PageState kind="no-access" title="Not one of your assessments">
              {r.error.message ?? "This quiz or assignment is not for a course you are registered for this semester."}
            </PageState>
          ) : (
            <PageState kind="error" action={<RetryButton variant="secondary" />}>
              We could not load this. Check your connection and try again.
            </PageState>
          )}
        </section>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <p className="text-body-sm text-ink-2">{`${r.data.course.code} · ${r.data.course.title} · ${r.data.kind === "QUIZ" ? "Quiz" : "Assignment"} · ${marks(r.data.totalMarks)} marks`}</p>
            <h1 className="text-h2 text-ink">{r.data.title}</h1>
          </div>
          <div className="flex max-w-3xl flex-col gap-4">{r.data.kind === "QUIZ" ? <Quiz a={r.data} /> : <Assignment a={r.data} />}</div>
        </>
      )}
    </StudentFrame>
  );
}
