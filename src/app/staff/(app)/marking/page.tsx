import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { MarkingOverview } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { ExamTabs } from "@/components/exams/tabs";
import { RemindButton } from "@/components/exams/marking";

export const metadata: Metadata = { title: "Marking" };

/** XO-09 marking progress for every exam this semester; the lecturer sees hers. */
export default async function MarkingPage() {
  const r = await apiGet<MarkingOverview>("/exam/marking").then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="marking progress" />;
  const d = r.data;
  const c = d.cards;
  return (
    <>
      <PageHeader title={`Marking progress · ${d.semester?.label ?? "this semester"}`} subtitle="Objective answers are marked automatically. Theory is marked by lecturers on screen; paper scores are uploaded." />
      <ExamTabs active="marking" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Exams sat", String(c.examsSat), `of ${c.examsScheduled} scheduled`],
          ["Objective marked", `${c.objectiveMarkedPercent}%`, `${c.objectiveScripts.toLocaleString("en-NG")} scripts`],
          ["Theory marked", `${c.theoryMarkedPercent}%`, `${c.theoryMarked.toLocaleString("en-NG")} of ${c.theoryTotal.toLocaleString("en-NG")} answers`],
          ["Paper scores in", `${c.paperIn} of ${c.paperTotal}`, c.paperLecturersToUpload ? `${c.paperLecturersToUpload} lecturer${c.paperLecturersToUpload === 1 ? "" : "s"} to upload` : "all in"],
        ].map(([k, v, sub]) => (
          <div key={k} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{v}</span>
            <span className="text-body-sm text-ink-2">{sub}</span>
          </div>
        ))}
      </div>
      {d.items.length ? (
        <DataTable
          caption="Exams"
          rows={d.items}
          rowKey={(i) => i.examId}
          columns={[
            {
              header: "Exam",
              cell: (i) => (
                <Link href={`/staff/marking/${i.examId}`} className="font-semibold text-ink hover:underline">
                  <span className="font-mono">{i.course.code}</span> · {i.course.title}
                </Link>
              ),
            },
            { header: "Mode", cell: (i) => i.modeLabel },
            { header: "Objective", cell: (i) => i.objectiveLabel ?? "—" },
            { header: "Theory", cell: (i) => i.theoryLabel ?? i.paperLabel ?? "—" },
            { header: "Lecturer", cell: (i) => i.lecturer ?? "—" },
            { header: "Status", cell: (i) => <Badge tone={i.status === "MARKED" ? "success" : i.mode === "PAPER" ? "warning" : "info"}>{i.statusLabel}</Badge> },
          ]}
          rowAction={(i) => (i.canRemind ? <RemindButton examId={i.examId} /> : <Link href={`/staff/marking/${i.examId}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">Open</Link>)}
        />
      ) : (
        <EmptyCard title="Nothing to mark yet" icon="grading">
          Exams show here once they are published. Objective answers are marked as each script arrives.
        </EmptyCard>
      )}
    </>
  );
}
