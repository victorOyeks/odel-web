import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { CourseList } from "@/lib/types-b8";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Assessments" };

const ROLE_LABEL = { LECTURER: "You teach it", FACILITATOR: "You mark a group", VIEWER: "View only" } as const;

/** The courses whose quizzes and assignments the signed-in person works on or reads. */
export default async function AssessmentCourses() {
  const r = await apiGet<CourseList>("/assessments/courses").then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="your courses" />;
  const d = r.data;
  const marks = d.items.some((c) => c.myRole !== "VIEWER");
  return (
    <>
      <PageHeader
        title="Assessments"
        subtitle={`Quizzes, assignments and coursework${d.semester ? ` · ${d.semester.label}` : ""}`}
        actions={
          marks ? (
            <ButtonLink href="/staff/assessments/marking" variant="secondary" leadingIcon="grading">
              Marking
            </ButtonLink>
          ) : undefined
        }
      />
      {d.items.length ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {d.items.map((c) => (
            <li key={c.id}>
              <Link href={`/staff/assessments/courses/${c.id}`} className="flex h-full flex-col gap-2 rounded-lg border border-line bg-surface p-5 hover:border-brand">
                <span className="flex items-center gap-2">
                  <span className="flex-1 text-h4 text-ink">{c.code}</span>
                  <Badge tone={c.myRole === "VIEWER" ? "neutral" : "brand"}>{ROLE_LABEL[c.myRole]}</Badge>
                </span>
                <span className="text-body text-ink-2">{c.title}</span>
                <span className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-2 text-body-sm text-ink-2">
                  <span>{`${c.assessments} assessment${c.assessments === 1 ? "" : "s"}`}</span>
                  <span className={c.toMark ? "font-semibold text-ink" : ""}>{`${c.toMark} to mark`}</span>
                  {c.onHold ? <span className="font-semibold text-warning-ink">{`${c.onHold} on hold`}</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyCard title="No courses this semester">You are not named on any course this session. Ask the ODeL office to name you on Staffing.</EmptyCard>
      )}
    </>
  );
}
