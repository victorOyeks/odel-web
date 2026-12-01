import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { OnHoldItem } from "@/lib/types-b8";
import { CourseHeader, loadCourse } from "@/components/assessments/headers";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "On hold for originality" };

/** MK-03b every submission of the course on hold for originality (all centres); a row opens MK-03 beside the marking. */
export default async function OnHold({ params }: PageProps<"/staff/assessments/courses/[courseId]/on-hold">) {
  const { courseId } = await params;
  const r = await loadCourse(courseId);
  if (!r.ok) return <LoadFailed result={r} what="this course" />;
  const c = r.data;
  const list = await apiGet<{ items: OnHoldItem[] }>(`/assessments/courses/${courseId}/on-hold`).then(expectSession);
  return (
    <>
      <CourseHeader c={c} tab="on-hold" title="On hold for originality" />
      {!list.ok ? (
        <LoadFailed result={list} what="the submissions on hold" />
      ) : list.data.items.length ? (
        <ul className="flex flex-col gap-3">
          {list.data.items.map((x) => (
            <li key={x.submissionId} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Link href={`/staff/assessments/submissions/${x.submissionId}`} className="text-label-lg text-ink hover:underline">
                  {x.student.fullName}
                </Link>
                <span className="text-body-sm text-ink-2">{`${x.assessmentTitle} · ${x.centreName ?? x.student.centreName ?? ""}${x.topSource ? ` · matches ${x.topSource}` : ""}`}</span>
              </div>
              <span className="font-mono text-h4 text-danger tabular-nums">{`${x.similarityPercent ?? 0}%`}</span>
              <Badge tone="warning">{x.status}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyCard title="Nothing on hold" icon="task_alt">No submission of this course is waiting for an originality decision.</EmptyCard>
      )}
    </>
  );
}
