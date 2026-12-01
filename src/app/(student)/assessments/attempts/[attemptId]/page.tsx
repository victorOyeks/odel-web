import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { one } from "@/lib/b7";
import { answerText, marks } from "@/lib/b8";
import type { AttemptResult } from "@/lib/types-b8";
import { StudentFrame } from "@/components/student/home";
import { RetryButton } from "@/components/states/retry-button";
import { Banner } from "@/components/ui/banner";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/nav-bits";
import { PageState } from "@/components/ui/page-state";

export const metadata: Metadata = { title: "Quiz result" };

/** AS-07 / AS-07b the result (score, right answers, short answers being marked) when the lecturer lets it show; E-39 time up. */
export default async function AttemptResultPage({ params, searchParams }: PageProps<"/assessments/attempts/[attemptId]">) {
  const s = await requireStudent();
  const { attemptId } = await params;
  const sp = await searchParams;
  const r = await apiGet<AttemptResult>(`/assessments/me/attempts/${attemptId}`);
  const timeUp = one(sp, "timeUp") === "1" || (r.ok && r.data.autoSubmitted);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="assessments" title="Assessments">
      <TextLink href="/assessments" className="-mb-3 w-fit text-body-sm">
        ← Assessments
      </TextLink>
      {!r.ok ? (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="error" action={<RetryButton variant="secondary" />}>
            We could not load your result. Check your connection and try again. Your answers are safe.
          </PageState>
        </section>
      ) : (
        <div className="flex max-w-3xl flex-col gap-4">
          <h1 className="text-h2 text-ink">{`Attempt ${r.data.number ?? ""} · submitted`}</h1>
          {timeUp ? <Banner tone="warning" icon="timer" title="Time is up. Your saved answers were submitted." /> : <Banner tone="success" title="Your answers were submitted" />}
          {r.data.resultsShown ? (
            <section className="flex items-center gap-4 rounded-lg border border-line bg-surface p-5">
              <span className="flex size-16 items-center justify-center rounded-full bg-brand-subtle text-brand">
                <Icon name="task_alt" size={32} />
              </span>
              <span className="flex flex-col">
                <span className="font-mono text-h2 text-ink tabular-nums">{`${marks(r.data.score)} of ${marks(r.data.totalMarks)}`}</span>
                <span className="text-body text-ink-2">{r.data.toMark ? `So far: ${r.data.toMark} short answer${r.data.toMark === 1 ? " is" : "s are"} being marked. We will tell you when the score is final.` : "Your best attempt counts towards your coursework."}</span>
              </span>
            </section>
          ) : (
            <Banner tone="info" title="Your result shows after the quiz closes">{r.data.resultsFrom ? `Come back after ${r.data.resultsFrom}. We will tell you.` : "We will tell you when it is ready."}</Banner>
          )}
          {r.data.questions?.length ? (
            <ol className="flex flex-col gap-3">
              {r.data.questions.map((q, i) => (
                <li key={q.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
                  <p className="flex items-start gap-2">
                    <Icon name={q.right === true ? "check_circle" : q.right === false ? "error" : "pending"} className={q.right === true ? "text-success" : q.right === false ? "text-danger" : "text-icon-2"} />
                    <span className="flex-1 text-body-lg text-ink">{`${i + 1}. ${q.text}`}</span>
                    <span className="font-mono text-label text-ink">{q.awarded != null ? `${marks(q.awarded)} / ${marks(q.marks)}` : `– / ${marks(q.marks)}`}</span>
                  </p>
                  <p className="text-body text-ink-2">{`Your answer: ${answerText(q.type, q.yourAnswer, q.options)}`}</p>
                  {q.right === false && q.rightAnswer != null ? <p className="text-body text-success-ink">{`Right answer: ${answerText(q.type, q.rightAnswer, q.options)}`}</p> : null}
                  {q.right == null && q.awarded == null ? <p className="text-body-sm text-ink-2">Being marked by hand.</p> : null}
                  {q.feedback ? <p className="text-body text-ink">{`Feedback: ${q.feedback}`}</p> : null}
                </li>
              ))}
            </ol>
          ) : null}
          <p className="text-body-sm text-ink-2">{r.data.status === "SUBMITTED" ? `Submitted${r.data.autoSubmitted ? " when the time ran out" : ""}.` : "Still in progress: open the quiz to carry on."}</p>
        </div>
      )}
    </StudentFrame>
  );
}
