import type { Metadata } from "next";
import { one } from "@/lib/b7";
import type { AssessmentItem } from "@/lib/types-b8";
import { AssessmentHeader, loadAssessment } from "@/components/assessments/headers";
import { RowMenu } from "@/components/assessments/course-actions";
import { PublishButton } from "@/components/assessments/publish";
import { QuizQuestions } from "@/components/assessments/quiz-questions";
import { BriefUpload, SettingsForm } from "@/components/assessments/settings";
import { Card, LoadFailed } from "@/components/staff/load-state";
import { Banner } from "@/components/ui/banner";

export const metadata: Metadata = { title: "Assessment" };

/** AB-02 / AB-02b quiz settings and AB-03 questions, AB-05 assignment builder with AB-05c who marks, publish (AB-04, AB-05b). */
export default async function AssessmentBuilder({ params, searchParams }: PageProps<"/staff/assessments/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const r = await loadAssessment(id);
  if (!r.ok) return <LoadFailed result={r} what="this assessment" />;
  const a = r.data;
  const item: AssessmentItem = { id: a.id, kind: a.kind, title: a.title, state: a.state, stateLabel: a.stateLabel, opensAt: a.opensAt, closesAt: a.closesAt, closesAtLabel: a.closesAtLabel, totalMarks: a.totalMarks };
  const lecturer = a.can.edit || a.can.publish || a.can.release;
  const marker = a.can.mark && !lecturer;
  return (
    <>
      <AssessmentHeader
        a={a}
        tab="settings"
        marker={marker}
        actions={
          <>
            {lecturer ? <RowMenu item={item} lecturer /> : null}
            {a.can.publish ? <PublishButton a={a} /> : null}
          </>
        }
      />
      {one(sp, "published") ? <Banner tone="success" title={`Published · opens ${a.opensAtLabel ?? ""}`}>Students registered for {a.course.code} are told when it opens.</Banner> : null}
      {one(sp, "copied") ? <Banner tone="info" title="This is a copy, saved as a draft">Change the dates before you publish it.</Banner> : null}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
        <SettingsForm key={`${a.id}-${a.status}-${a.title}-${a.closesAt}`} a={a} />
        <div className="flex flex-col gap-6">
          {a.kind === "QUIZ" ? <QuizQuestions key={(a.quiz?.questions ?? []).map((q) => `${q.id}${q.answer ?? ""}${q.text}`).join("|")} a={a} focus={one(sp, "question") || undefined} /> : null}
          {a.kind === "ASSIGNMENT" ? (
            <>
              <BriefUpload a={a} />
              <Card title="Who marks each group">
                {a.assignment?.groupsWithoutFacilitator.length ? (
                  <Banner tone="warning" title={`No facilitator for ${a.assignment.groupsWithoutFacilitator.join(", ")}`}>
                    You mark that group yourself, or ask the ODeL office to name a facilitator on Staffing.
                  </Banner>
                ) : null}
                <ul className="flex flex-col divide-y divide-line">
                  {(a.assignment?.groups ?? []).map((g) => (
                    <li key={g.centreId} className="flex flex-wrap items-center gap-x-3 py-2 text-body">
                      <span className="flex-1 font-semibold text-ink">{g.centreName}</span>
                      <span className={g.facilitator ? "text-ink" : "font-semibold text-warning-ink"}>{g.facilitator?.name ?? "No facilitator"}</span>
                      <span className="w-28 text-right text-ink-2">{`${g.students} student${g.students === 1 ? "" : "s"}`}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
