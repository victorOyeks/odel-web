import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { ExamMarking, ResultRow } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";
import { TextLink } from "@/components/ui/nav-bits";
import { CompleteMarking } from "@/components/exams/marking";

export const metadata: Metadata = { title: "Scripts to mark" };

/** LX-01 scripts to mark (per question: answered, marked, average), complete marking; results once marked. */
export default async function ExamMarkingPage({ params }: PageProps<"/staff/marking/[examId]">) {
  const { examId } = await params;
  const r = await apiGet<ExamMarking>(`/exam/exams/${examId}/marking`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="marking" />;
  const m = r.data;
  const e = m.exam;
  const results = await apiGet<{ items: ResultRow[] }>(`/exam/exams/${examId}/results`);
  const paper = e.mode === "PAPER";
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href="/staff/marking">← Marking</TextLink>
        <PageHeader
          title={`Marking · ${e.course.code} ${e.title.toLowerCase()}`}
          subtitle={paper ? "Upload the paper scores from the sheet, then submit them." : "Objective answers are marked. Mark theory answers question by question; names are hidden until you submit."}
          actions={e.status === "MARKED" ? <Badge tone="success">Marking complete</Badge> : <CompleteMarking examId={examId} can={m.canComplete || paper} label="Submit scores" />}
        />
      </div>
      {e.status === "MARKED" ? <Banner tone="success" title="Marking complete">Scores are final for this exam; the exam officer was told. They now show on the lecturer&apos;s result sheet under Results.</Banner> : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Scripts", String(m.scripts), `${m.registered} registered · ${m.absent} absent`],
          ["Objective", paper ? "—" : "Marked", m.objective.average != null ? `average ${m.objective.average} / ${m.objective.max}` : ""],
          ["Theory answers", paper ? "—" : `${m.theory.marked} of ${m.theory.total}`, paper ? "" : `${m.theory.perScript} per script`],
          ["Due", m.dueLabel ?? "—", "to submit scores to the HOD"],
        ].map(([k, v, sub]) => (
          <div key={k} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h3 text-ink">{v}</span>
            <span className="text-body-sm text-ink-2">{sub}</span>
          </div>
        ))}
      </div>
      {paper ? (
        <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-5">
          <h2 className="text-h4 text-ink">Paper scores</h2>
          <p className="text-body text-ink-2">Download the sheet of registered students, fill in each score out of {e.totalMarks}, then upload it. Nothing is saved until you confirm the report.</p>
          <Link href={`/staff/marking/${examId}/scores`} className="inline-flex h-12 w-fit items-center gap-2 rounded-md bg-brand px-4 text-label text-white hover:brightness-110 md:h-10">
            Upload paper scores
          </Link>
        </section>
      ) : (
        <DataTable
          caption="Theory questions"
          rows={m.theory.questions}
          rowKey={(q) => q.questionId}
          columns={[
            { header: "Question", cell: (q) => <span className="font-semibold">{q.label}</span> },
            { header: "Answered", cell: (q) => String(q.answered), numeric: true },
            { header: "Marked", cell: (q) => (q.marked === q.answered ? <Badge tone="success">{`${q.marked} · done`}</Badge> : `${q.marked} of ${q.answered}`) },
            { header: "Average", cell: (q) => (q.average != null ? `${q.average} / ${q.marks}` : "—") },
          ]}
          rowAction={(q) =>
            e.status === "MARKED" ? null : (
              <Link href={`/staff/marking/${examId}/questions/${q.questionId}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                {q.marked === q.answered ? "Review" : q.marked ? "Continue marking" : "Start marking"}
              </Link>
            )
          }
        />
      )}
      {results.ok && results.data.items.length ? (
        <details className="rounded-lg border border-line bg-surface p-4">
          <summary className="cursor-pointer text-label text-ink">{`Results so far (${results.data.items.length})`}</summary>
          <div className="mt-3">
            <DataTable
              caption="Results"
              rows={results.data.items}
              rowKey={(x) => x.studentId}
              columns={[
                { header: m.namesShown ? "Student" : "Matric number", cell: (x) => (m.namesShown ? `${x.fullName} · ${x.matricNumber}` : x.matricNumber) },
                { header: "Objective", cell: (x) => (x.objective ?? "—").toString(), numeric: true },
                { header: "Theory", cell: (x) => (x.theory ?? "—").toString(), numeric: true },
                { header: "Score", cell: (x) => (x.score != null ? `${x.score} / ${x.maxScore}` : "—") },
                { header: "Status", cell: (x) => <Badge tone={x.status === "SCORED" ? "success" : x.status === "ABSENT" ? "danger" : "warning"}>{x.status === "AWAITING_THEORY" ? "Theory to mark" : x.status.toLowerCase()}</Badge> },
              ]}
            />
            <a href={`/api/v1/exam/exams/${examId}/results.csv`} className="mt-2 inline-flex min-h-12 items-center gap-1 text-label text-brand hover:underline md:min-h-0">
              Download results (CSV)
            </a>
          </div>
        </details>
      ) : null}
    </>
  );
}
