import type { Metadata } from "next";
import { CourseHeader, loadCourse } from "@/components/assessments/headers";
import { WeightsForm } from "@/components/assessments/weights";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";

export const metadata: Metadata = { title: "Coursework weighting" };

/** AB-06 / AB-06b coursework weighting. */
export default async function Weights({ params }: PageProps<"/staff/assessments/courses/[courseId]/weights">) {
  const { courseId } = await params;
  const r = await loadCourse(courseId);
  if (!r.ok) return <LoadFailed result={r} what="this course" />;
  const c = r.data;
  return (
    <>
      <CourseHeader c={c} tab="weights" title="Coursework weighting" />
      {c.items.some((a) => a.state !== "DRAFT") ? <WeightsForm key={c.items.map((a) => `${a.id}${a.weight}`).join("|")} c={c} /> : <EmptyCard title="Nothing to weigh yet">Publish a quiz or an assignment first; drafts get a weight once published.</EmptyCard>}
    </>
  );
}
