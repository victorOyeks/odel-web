import type { Metadata } from "next";
import Link from "next/link";
import { STATE_LABEL, STATE_TONE, lagosLabel, marks } from "@/lib/b8";
import type { AssessmentItem, CourseView } from "@/lib/types-b8";
import { CourseHeader, loadCourse } from "@/components/assessments/headers";
import { NewAssessment, RowMenu } from "@/components/assessments/course-actions";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Course assessments" };

/** Where a row opens: a draft's builder, a quiz's results, an assignment's marking (by centre for the lecturer, the group for a facilitator). */
function rowHref(c: CourseView, a: AssessmentItem) {
  if (a.state === "DRAFT") return `/staff/assessments/${a.id}`;
  if (a.kind === "QUIZ") return `/staff/assessments/${a.id}/results`;
  return c.myRole === "FACILITATOR" ? `/staff/assessments/${a.id}/submissions` : `/staff/assessments/${a.id}/groups`;
}

function opensOrDue(a: AssessmentItem) {
  if (a.state === "DRAFT" || a.state === "SCHEDULED") return a.opensAt ? `Opens ${lagosLabel(a.opensAt)}` : "Not set";
  if (a.state === "CLOSED") return a.stateLabel;
  return `${a.kind === "QUIZ" ? "Closes" : "Due"} ${a.closesAtLabel ?? ""}`;
}

/** AB-01 course assessments with the AB-01d row menu, the coursework total and the on-hold banner; AB-01b when empty. */
export default async function CourseAssessments({ params }: PageProps<"/staff/assessments/courses/[courseId]">) {
  const { courseId } = await params;
  const r = await loadCourse(courseId);
  if (!r.ok) return <LoadFailed result={r} what="this course's assessments" />;
  const c = r.data;
  const lecturer = c.myRole === "LECTURER";
  return (
    <>
      <CourseHeader
        c={c}
        tab="assessments"
        title="Assessments"
        actions={
          <>
            <ButtonLink href={`/staff/assessments/courses/${c.course.id}/gradebook`} variant="secondary" leadingIcon="calculate">
              Gradebook
            </ButtonLink>
            {lecturer ? <NewAssessment courseId={c.course.id} courseCode={c.course.code} /> : null}
          </>
        }
      />
      {c.onHold && c.myRole !== "FACILITATOR" ? (
        <Banner tone="warning" title={`${c.onHold} submission${c.onHold === 1 ? "" : "s"} on hold for originality`} action={<TextLink href={`/staff/assessments/courses/${c.course.id}/on-hold`}>Review</TextLink>}>
          Their marks wait until the lecturer clears them.
        </Banner>
      ) : null}
      {!c.weightsOk && c.items.some((a) => a.state !== "DRAFT") ? (
        <Banner tone="warning" title={`The weights add up to ${marks(c.weightsTotal)}, but coursework is out of ${c.caTotal}`} action={<TextLink href={`/staff/assessments/courses/${c.course.id}/weights`}>Fix the weighting</TextLink>}>
          The gradebook cannot be sent to the score sheet until they add up.
        </Banner>
      ) : null}
      {c.items.length ? (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{`${c.course.code} assessments`}</caption>
              <thead className="bg-subtle text-label-sm text-ink-2">
                <tr>
                  {["Assessment", "Type", "Counts for", "Opens / due", "Status", "Progress", ""].map((h, i) => (
                    <th key={i} scope="col" className="h-10 px-4 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {c.items.map((a) => (
                  <tr key={a.id} className="border-t border-line">
                    <th scope="row" className="px-4 py-3 font-normal">
                      <Link href={rowHref(c, a)} className="font-semibold text-ink hover:underline">
                        {a.title}
                      </Link>
                    </th>
                    <td className="px-4 text-body text-ink">{a.kind === "QUIZ" ? "Quiz" : "Assignment"}</td>
                    <td className="px-4 font-mono text-body text-ink tabular-nums">{a.weight != null ? marks(a.weight) : "–"}</td>
                    <td className="px-4 text-body text-ink">{opensOrDue(a)}</td>
                    <td className="px-4">
                      <Badge tone={STATE_TONE[a.state]}>{STATE_LABEL[a.state]}</Badge>
                    </td>
                    <td className="px-4 text-body text-ink-2">{a.progress}</td>
                    <td className="px-2 text-right">
                      <RowMenu item={a} lecturer={lecturer} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-line bg-subtle">
                  <th scope="row" colSpan={2} className="px-4 py-3 text-label text-ink">
                    Coursework total
                  </th>
                  <td colSpan={5} className={`px-4 font-mono text-label ${c.weightsOk ? "text-success-ink" : "text-warning-ink"}`}>
                    {`${marks(c.weightsTotal)} of ${c.caTotal}`}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <ul className="flex flex-col gap-3 md:hidden" aria-label={`${c.course.code} assessments`}>
            {c.items.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
                <span className="flex items-start gap-2">
                  <Link href={rowHref(c, a)} className="flex-1 text-label-lg text-ink hover:underline">
                    {a.title}
                  </Link>
                  <Badge tone={STATE_TONE[a.state]}>{STATE_LABEL[a.state]}</Badge>
                </span>
                <span className="text-body text-ink-2">{`${a.kind === "QUIZ" ? "Quiz" : "Assignment"} · counts for ${a.weight != null ? marks(a.weight) : "–"} · ${opensOrDue(a)}`}</span>
                <span className="text-body-sm text-ink-2">{a.progress}</span>
                <span>
                  <RowMenu item={a} lecturer={lecturer} />
                </span>
              </li>
            ))}
            <li className={`rounded-lg bg-subtle p-4 text-label ${c.weightsOk ? "text-success-ink" : "text-warning-ink"}`}>{`Coursework total ${marks(c.weightsTotal)} of ${c.caTotal}`}</li>
          </ul>
        </>
      ) : (
        <EmptyCard title="No assessments yet" icon="quiz">
          {lecturer ? "Create a quiz or an assignment. You can reuse questions from your question bank." : "The lecturer has not set any quizzes or assignments for this course yet."}
        </EmptyCard>
      )}
    </>
  );
}
