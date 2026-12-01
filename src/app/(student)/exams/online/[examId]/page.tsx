import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MyOnlineExam } from "@/lib/types-b10";
import { StudentFrame } from "@/components/student/home";
import { OnlineExam } from "@/components/b10/online-exam";
import { ButtonLink } from "@/components/ui/button";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "Online exam" };

/** PX-01 … PX-07: one online proctored exam, from the camera check to the review result. */
export default async function OnlineExamPage({ params }: PageProps<"/exams/online/[examId]">) {
  const { examId } = await params;
  const s = await requireStudent();
  const r = await apiGet<MyOnlineExam>(`/exam/online/exams/${encodeURIComponent(examId)}`);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="exams" title="Online exam">
      {r.ok ? (
        <OnlineExam initial={r.data} />
      ) : (
        <section className="rounded-lg border border-line bg-surface">
          {r.status === 404 ? (
            <PageState kind="empty" icon="assignment" title="We could not find this online exam" action={<ButtonLink href="/exams" variant="secondary">Back to my exams</ButtonLink>}>
              It may not be published yet. Check your exam timetable, or ask the ODeL office.
            </PageState>
          ) : r.status === 403 ? (
            <PageState kind="no-access" action={<ButtonLink href="/exams" variant="secondary">Back to my exams</ButtonLink>}>
              {r.error.message ?? "This exam is not on your timetable. Check your registration, or ask the ODeL office."}
            </PageState>
          ) : (
            <PageState kind="error" action={<RetryButton variant="secondary" />}>
              We could not load the exam. Check your connection and try again.
            </PageState>
          )}
        </section>
      )}
    </StudentFrame>
  );
}
