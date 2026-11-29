import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { SLOT_TONE } from "@/lib/b5";
import type { Absentee, CbtCentre, CbtExam, Slot } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";
import { ExamTabs } from "@/components/exams/tabs";
import { Absentees, ScheduleButton } from "@/components/exams/timetable";

export const metadata: Metadata = { title: "Exam timetable" };

const KIND: Record<string, string> = { REGULAR: "", SPECIAL: "Special", MAKEUP: "Make-up" };

/** XO-07 the exam timetable (sittings), XO-08 schedule, XO-09c absentees and make-ups (?tab=absentees). */
export default async function TimetablePage({ searchParams }: PageProps<"/staff/exam-timetable">) {
  const sp = await searchParams;
  const tab = sp.tab === "absentees" ? "absentees" : "timetable";
  const [slots, exams, centres, abs] = await Promise.all([
    apiGet<{ items: Slot[] }>("/cbt/slots").then(expectSession),
    apiGet<{ items: CbtExam[] }>("/cbt/exams"),
    apiGet<{ items: CbtCentre[] }>("/cbt/centres"),
    tab === "absentees" ? apiGet<{ items: Absentee[] }>("/cbt/absentees") : Promise.resolve(null),
  ]);
  if (!slots.ok) return <LoadFailed result={slots} what="the exam timetable" />;
  const ex = exams.ok ? exams.data.items : [];
  const upcoming = slots.data.items.filter((s) => s.status !== "CANCELLED");
  return (
    <>
      <PageHeader title={tab === "absentees" ? "Absentees and make-ups" : "Exam timetable"} subtitle={tab === "absentees" ? "Candidates marked absent when their sitting ended. Book them into a make-up sitting with a new slip." : `${upcoming.length} sitting${upcoming.length === 1 ? "" : "s"} · times are Lagos time`} actions={tab === "timetable" ? <ScheduleButton exams={ex} centres={centres.ok ? centres.data.items : []} /> : undefined} />
      <ExamTabs active={tab === "absentees" ? "absentees" : "timetable"} />
      {typeof sp.done === "string" ? <Banner tone="success" title={sp.done} /> : null}
      {tab === "absentees" ? (
        abs && abs.ok ? (
          abs.data.items.length ? (
            <Absentees items={abs.data.items} exams={ex} />
          ) : (
            <EmptyCard title="No absentees" icon="how_to_reg">
              Candidates who never sign in are marked absent when their sitting ends. They show here to book a make-up.
            </EmptyCard>
          )
        ) : (
          <LoadFailed result={abs ?? { ok: false, status: 0, error: { error: "network" } }} what="the absentees" />
        )
      ) : upcoming.length ? (
        <DataTable
          caption="Sittings"
          rows={slots.data.items}
          rowKey={(s) => s.id}
          columns={[
            {
              header: "When",
              cell: (s) => (
                <Link href={`/staff/exam-timetable/${s.id}`} className={`font-semibold hover:underline ${s.status === "CANCELLED" ? "text-ink-3 line-through" : "text-ink"}`}>
                  {s.label}
                </Link>
              ),
            },
            {
              header: "Exam",
              cell: (s) => (
                <span>
                  <span className="font-mono">{s.course.code}</span> · {s.exam.mode === "CBT" ? "CBT" : "Paper"}
                  {KIND[s.kind] ? ` · ${KIND[s.kind]}` : ""}
                </span>
              ),
            },
            { header: "Candidates", cell: (s) => s.candidates.toLocaleString("en-NG"), numeric: true },
            { header: "Seated", cell: (s) => `${s.seated} of ${s.candidates - s.notEligible}` },
            { header: "Not eligible", cell: (s) => (s.notEligible ? <Badge tone="warning">{`${s.notEligible} fee not paid`}</Badge> : "—") },
            { header: "Status", cell: (s) => <Badge tone={SLOT_TONE[s.status]}>{s.status === "DRAFT" ? "Draft" : s.status === "PUBLISHED" ? "Published" : "Cancelled"}</Badge> },
          ]}
          rowAction={(s) => (
            <Link href={`/staff/exam-timetable/${s.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
              Open
            </Link>
          )}
        />
      ) : (
        <EmptyCard title="No sittings yet" icon="calendar_today">
          {ex.length ? "Press Schedule a sitting to put a published exam on the timetable." : "Publish an exam first (Exams), then schedule its sittings here."}
        </EmptyCard>
      )}
    </>
  );
}
