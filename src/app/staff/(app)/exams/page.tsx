import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { EXAM_TONE } from "@/lib/b5";
import type { ExamList } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { ExamTabs } from "@/components/exams/tabs";
import { CreateExamButton } from "@/components/exams/exam-setup";

export const metadata: Metadata = { title: "Exams" };

const ACTION: Record<string, [string, (id: string) => string]> = {
  SET_UP: ["Set up", (id) => `/staff/exams/${id}`],
  MARK_THEORY: ["Mark theory", (id) => `/staff/marking/${id}`],
  UPLOAD_SCORES: ["Upload scores", (id) => `/staff/marking/${id}/scores`],
  VIEW: ["Open", (id) => `/staff/exams/${id}`],
};

/** XO-05c Exams this semester (the lecturer's LX-05 My exams). */
export default async function ExamsPage() {
  const [r, role] = await Promise.all([apiGet<ExamList>("/exam/exams").then(expectSession), activeRole()]);
  if (!r.ok) return <LoadFailed result={r} what="the exams" />;
  const d = r.data;
  const lecturer = role === "LECTURER";
  return (
    <>
      <PageHeader title={lecturer ? "My exams" : "Exams"} subtitle={`${d.semester?.label ?? "This semester"} · ${d.items.length} exam${d.items.length === 1 ? "" : "s"}${lecturer ? " · paper exam scores are due 7 working days after the sitting" : ""}`} actions={!lecturer ? <CreateExamButton courses={d.courses} /> : undefined} />
      <ExamTabs active="exams" />
      {d.items.length ? (
        <DataTable
          caption="Exams"
          rows={d.items}
          rowKey={(e) => e.id}
          columns={[
            {
              header: "Course",
              cell: (e) => (
                <Link href={ACTION[e.action][1](e.id)} className="font-semibold text-ink hover:underline">
                  <span className="font-mono">{e.course.code}</span> · {e.course.title}
                </Link>
              ),
            },
            { header: "Mode", cell: (e) => e.modeLabel },
            { header: "Questions", cell: (e) => e.questionsLabel },
            { header: "Length", cell: (e) => e.durationLabel },
            { header: "Candidates", cell: (e) => e.candidates.toLocaleString("en-NG"), numeric: true },
            { header: lecturer ? "Scores due" : "Lecturer", cell: (e) => (lecturer ? (e.scoresDueLabel ?? "—") : (e.lecturer ?? "—")) },
            { header: "Status", cell: (e) => <Badge tone={EXAM_TONE[e.status]}>{e.marking?.label && e.status !== "DRAFT" ? `${e.statusLabel} · ${e.marking.label}` : e.statusLabel}</Badge> },
          ]}
          rowAction={(e) => (
            <Link href={ACTION[e.action][1](e.id)} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
              {ACTION[e.action][0]}
            </Link>
          )}
        />
      ) : (
        <EmptyCard title="No exams yet" icon="assignment">
          {lecturer ? "Your courses' exams show here once the exams unit sets them." : "Press Set an exam to choose a course and how students sit it."}
        </EmptyCard>
      )}
    </>
  );
}
