import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Exam } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { TextLink } from "@/components/ui/nav-bits";
import { PaperScores } from "@/components/exams/marking";

export const metadata: Metadata = { title: "Upload paper scores" };

/** LX-03 … LX-04e */
export default async function ScoresPage({ params }: PageProps<"/staff/marking/[examId]/scores">) {
  const { examId } = await params;
  const r = await apiGet<Exam>(`/exam/exams/${examId}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the exam" />;
  const e = r.data;
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href={`/staff/marking/${examId}`}>← Marking</TextLink>
        <PageHeader title={`Upload paper exam scores · ${e.course.code}`} subtitle={`${e.candidates} registered · scores out of ${e.totalMarks}`} />
      </div>
      <PaperScores examId={examId} code={e.course.code} max={e.totalMarks} registered={e.candidates} />
    </>
  );
}
