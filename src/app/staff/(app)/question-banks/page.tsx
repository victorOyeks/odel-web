import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { BANK_TONE } from "@/lib/b5";
import type { BankList } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { ExamTabs } from "@/components/exams/tabs";
import { CreateBankButton } from "@/components/exams/banks";

export const metadata: Metadata = { title: "Question banks" };

/** XO-01 Question banks (the lecturer's own courses: XO-02d). */
export default async function QuestionBanksPage() {
  const r = await apiGet<BankList>("/exam/banks").then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the question banks" />;
  const items = r.data.items;
  const manage = items.some((i) => i.canManage);
  const without = items.filter((i) => !i.bankId).map((i) => i.course);
  const totals = items.reduce((a, i) => ({ q: a.q + i.questions, wait: a.wait + i.awaitingReview, locked: a.locked + (i.status === "LOCKED" ? 1 : 0) }), { q: 0, wait: 0, locked: 0 });
  return (
    <>
      <PageHeader title="Question banks" subtitle="One bank per course. Lecturers add questions; the exams unit reviews and locks them." actions={manage ? <CreateBankButton courses={without} /> : undefined} />
      <ExamTabs active="banks" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Courses", items.length],
          ["Questions", totals.q],
          ["Awaiting review", totals.wait],
          ["Locked for exams", totals.locked],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{Number(v).toLocaleString("en-NG")}</span>
          </div>
        ))}
      </div>
      {items.length ? (
        <DataTable
          caption="Question banks"
          rows={items}
          rowKey={(b) => b.course.id}
          columns={[
            {
              header: "Course",
              cell: (b) =>
                b.bankId ? (
                  <Link href={`/staff/question-banks/${b.bankId}`} className="font-semibold text-ink hover:underline">
                    <span className="font-mono">{b.course.code}</span> · {b.course.title}
                  </Link>
                ) : (
                  <span>
                    <span className="font-mono">{b.course.code}</span> · {b.course.title}
                  </span>
                ),
            },
            { header: "Questions", cell: (b) => b.questions.toLocaleString("en-NG"), numeric: true },
            { header: "Topics", cell: (b) => (b.topics ? b.topics : "—"), numeric: true },
            { header: "Easy / medium / hard", cell: (b) => (b.bankId ? `${b.approved.easy} / ${b.approved.medium} / ${b.approved.hard}` : "—") },
            { header: "Review", cell: (b) => (b.awaitingReview ? <Badge tone="warning">{`${b.awaitingReview} waiting`}</Badge> : b.returned ? <Badge tone="danger">{`${b.returned} returned`}</Badge> : "—") },
            { header: "Last change", cell: (b) => b.lastChange?.label ?? "—" },
            { header: "Status", cell: (b) => <Badge tone={BANK_TONE[b.status]}>{b.statusLabel}</Badge> },
          ]}
          rowAction={(b) =>
            b.bankId ? (
              <Link href={`/staff/question-banks/${b.bankId}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                Open
              </Link>
            ) : (
              <span className="text-body-sm text-ink-3">{manage ? "Create a bank" : "No bank yet"}</span>
            )
          }
        />
      ) : (
        <EmptyCard title="No courses yet" icon="quiz">
          {r.data.empty ?? "No courses yet. Ask the ODeL office to name you as exam officer on Staffing."}
        </EmptyCard>
      )}
    </>
  );
}
