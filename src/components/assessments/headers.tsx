import "server-only";
import type { ReactNode } from "react";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { ApiResult } from "@/lib/api/result";
import { STATE_LABEL, STATE_TONE } from "@/lib/b8";
import type { Assessment, CourseView } from "@/lib/types-b8";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { TabLinks, TextLink } from "@/components/ui/nav-bits";

export const loadCourse = (courseId: string): Promise<ApiResult<CourseView>> => apiGet<CourseView>(`/assessments/courses/${courseId}`).then(expectSession);
export const loadAssessment = (id: string): Promise<ApiResult<Assessment>> => apiGet<Assessment>(`/assessments/${id}`).then(expectSession);

export type CourseTab = "assessments" | "bank" | "weights" | "gradebook" | "on-hold";

/** "CSC 201 · Assessments" with the course tabs (AB-01, the bank, AB-06, MK-06, MK-03b). */
export function CourseHeader({ c, tab, title, actions }: { c: CourseView; tab: CourseTab; title: string; actions?: ReactNode }) {
  const base = `/staff/assessments/courses/${c.course.id}`;
  const tabs = [
    { key: "assessments", label: "Assessments", href: base },
    { key: "bank", label: "Question bank", href: `${base}/bank` },
    { key: "weights", label: "Weighting", href: `${base}/weights` },
    { key: "gradebook", label: "Gradebook", href: `${base}/gradebook` },
  ];
  if (c.myRole !== "FACILITATOR") tabs.push({ key: "on-hold", label: c.onHold ? `On hold (${c.onHold})` : "On hold", href: `${base}/on-hold` });
  return (
    <>
      <TextLink href="/staff/assessments" className="-mb-3 w-fit text-body-sm">
        ← All courses
      </TextLink>
      <PageHeader
        title={`${c.course.code} · ${title}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>{`${c.course.title}${c.semester ? ` · ${c.semester.label}` : ""} · coursework is ${c.caTotal} of 100`}</span>
            {c.myRole === "VIEWER" ? <Badge tone="neutral">View only</Badge> : null}
            {c.myRole === "FACILITATOR" ? <Badge tone="info">Facilitator</Badge> : null}
          </span>
        }
        actions={actions}
      />
      <TabLinks label="Course assessments" active={tab} tabs={tabs} />
    </>
  );
}

export type AssessmentTab = "settings" | "results" | "short-answers" | "groups" | "submissions" | "extensions";

/** One quiz or assignment: back to the course, the title and state, and its tabs. */
export function AssessmentHeader({ a, tab, actions, marker = false }: { a: Assessment; tab: AssessmentTab; actions?: ReactNode; marker?: boolean }) {
  const base = `/staff/assessments/${a.id}`;
  const lecturerOrViewer = !marker;
  const tabs =
    a.kind === "QUIZ"
      ? [
          { key: "settings", label: "Settings and questions", href: base },
          ...(a.status !== "DRAFT"
            ? [
                { key: "results", label: "Results", href: `${base}/results` },
                { key: "short-answers", label: "Short answers", href: `${base}/short-answers` },
              ]
            : []),
        ]
      : [
          { key: "settings", label: "Settings and rubric", href: base },
          ...(a.status !== "DRAFT"
            ? [
                ...(lecturerOrViewer ? [{ key: "groups", label: "By centre", href: `${base}/groups` }] : []),
                { key: "submissions", label: "Submissions", href: `${base}/submissions` },
                { key: "extensions", label: "More time", href: `${base}/extensions` },
              ]
            : []),
        ];
  return (
    <>
      <TextLink href={`/staff/assessments/courses/${a.course.id}`} className="-mb-3 w-fit text-body-sm">
        {`← ${a.course.code} assessments`}
      </TextLink>
      <PageHeader
        title={a.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={STATE_TONE[a.state]}>{STATE_LABEL[a.state]}</Badge>
            <span>{`${a.course.code} · ${a.kind === "QUIZ" ? "Quiz" : "Assignment"} · ${a.totalMarks} marks${a.weight != null ? ` · counts for ${a.weight}` : ""} · ${a.stateLabel}`}</span>
          </span>
        }
        actions={actions}
      />
      <TabLinks label={a.title} active={tab} tabs={tabs} />
    </>
  );
}

/**
 * The course's centre groups for a centre filter. The API has no centre list on the course, so they come from one of its
 * assignments (`assignment.groups`); a course with no assignment yet shows no centre filter.
 */
export async function loadCentres(c: CourseView): Promise<{ id: string; name: string }[]> {
  const first = c.items.find((a) => a.kind === "ASSIGNMENT");
  if (!first) return [];
  const r = await apiGet<Assessment>(`/assessments/${first.id}`);
  if (!r.ok) return [];
  return (r.data.assignment?.groups ?? []).map((g) => ({ id: g.centreId, name: g.centreName }));
}
