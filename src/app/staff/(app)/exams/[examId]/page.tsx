import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { EXAM_TONE } from "@/lib/b5";
import type { Bank, Exam, QuestionPage } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { TextLink } from "@/components/ui/nav-bits";
import { ExamSetup } from "@/components/exams/exam-setup";

export const metadata: Metadata = { title: "Set the exam" };

/** XO-05 set the exam (XO-05b too few questions, XO-05e … XO-05h paper exams). */
export default async function ExamPage({ params }: PageProps<"/staff/exams/[examId]">) {
  const { examId } = await params;
  const r = await apiGet<Exam>(`/exam/exams/${examId}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the exam" />;
  const e = r.data;
  const [bank, theory] = e.bank ? await Promise.all([apiGet<Bank>(`/exam/banks/${e.bank.id}`), apiGet<QuestionPage>(`/exam/banks/${e.bank.id}/questions?status=APPROVED&type=THEORY&size=50`)]) : [null, null];
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href="/staff/exams">← Exams</TextLink>
        <PageHeader title={`${e.course.code} · ${e.course.title}`} subtitle={e.subtitle} actions={
            <span className="flex flex-wrap items-center gap-2">
              <Badge tone={EXAM_TONE[e.status]}>{e.mode === "CBT" ? `CBT · ${e.status.toLowerCase()}` : `Paper · ${e.status.toLowerCase()}`}</Badge>
              {e.mode === "CBT" ? (
                <ButtonLink href={`/staff/exams/${e.id}/online`} variant="secondary" size="sm" leadingIcon="videocam">
                  Online exam rules
                </ButtonLink>
              ) : null}
            </span>
          }
        />
      </div>
      <ExamSetup exam={e} bank={bank?.ok ? bank.data : null} theory={theory?.ok ? theory.data.items.filter((q) => q.type === "THEORY") : []} />
    </>
  );
}
