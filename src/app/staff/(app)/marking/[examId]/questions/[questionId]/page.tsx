import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Script } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { TextLink } from "@/components/ui/nav-bits";
import { MarkScript } from "@/components/exams/marking";

export const metadata: Metadata = { title: "Theory marking" };

/** LX-02 theory marking: the next unmarked answer to this question (or ?script=), anonymous. */
export default async function MarkQuestionPage({ params, searchParams }: PageProps<"/staff/marking/[examId]/questions/[questionId]">) {
  const { examId, questionId } = await params;
  const sp = await searchParams;
  const script = typeof sp.script === "string" ? sp.script : "";
  const base = `/exam/exams/${examId}/marking/questions/${questionId}`;
  const r = script ? await apiGet<Script>(`${base}/scripts/${script}`).then(expectSession) : await apiGet<{ script: Script | null; message: string | null }>(`${base}/next`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the script" />;
  const s = "submissionId" in r.data ? (r.data as Script) : (r.data as { script: Script | null }).script;
  const back = <TextLink href={`/staff/marking/${examId}`}>← Scripts to mark</TextLink>;
  if (!s)
    return (
      <>
        <div className="flex flex-col gap-1">
          {back}
          <PageHeader title="Every answer is marked" />
        </div>
        <EmptyCard title={(r.data as { message: string | null }).message ?? "Every answer to this question is marked."} icon="task_alt">
          Go back to the list to mark another question, or submit the scores when everything is marked.
        </EmptyCard>
      </>
    );
  return (
    <>
      <div className="flex flex-col gap-1">
        {back}
        <PageHeader title={s.label} subtitle={`Candidate ${s.candidate} (names are hidden) · ${s.question.marks} marks`} />
      </div>
      <MarkScript examId={examId} initial={s} />
    </>
  );
}
