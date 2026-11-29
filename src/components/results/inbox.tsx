import Link from "next/link";
import type { Inbox, ResultsSettings } from "@/lib/types-b6";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { Icon } from "@/components/ui/icon";
import { EmptyCard } from "@/components/staff/load-state";
import { BulkApprove, ReturnSheets } from "./approvals";

const WHO: Record<string, string> = { HOD: "the HOD", FACULTY_BOARD: "the faculty board", DIRECTOR: "the ODeL director", SENATE: "Senate (the Registry records it)" };

/** The step after this one in the university's approval order, as a phrase ("the faculty board"). */
export function nextAfter(settings: ResultsSettings | null, kind: string | undefined) {
  const steps = settings?.steps.map((s) => s.kind) ?? ["HOD", "FACULTY_BOARD", "DIRECTOR", "SENATE"];
  const i = kind ? steps.indexOf(kind as never) : -1;
  const next = i >= 0 ? steps[i + 1] : undefined;
  return next ? WHO[next] : "the ODeL director to publish";
}

/** RS-08 (HOD), RS-12a (dean), RS-13a (director): what waits at my step, grouped, with each group's summary line. */
export function InboxView({ inbox, semesterId, settings }: { inbox: Inbox; semesterId: string; settings: ResultsSettings | null }) {
  const next = nextAfter(settings, inbox.step);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Course sheets waiting", String(inbox.counts.sheets), `at your step (${inbox.stepLabel ?? ""})`],
          ["Groups", String(inbox.groups.length), inbox.step === "DIRECTOR" ? "faculties" : "departments"],
          ["Students", inbox.groups.reduce((a, g) => a + g.students, 0).toLocaleString("en-NG"), "on the waiting sheets"],
          ["Change requests", String(inbox.counts.changes), inbox.counts.changes ? "waiting for you" : "none waiting"],
        ].map(([k, v, sub]) => (
          <div key={k} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{v}</span>
            <span className="text-body-sm text-ink-2">{sub}</span>
          </div>
        ))}
      </div>
      {inbox.changes.length ? (
        <Link href="/staff/results/changes" className="flex items-center gap-3 rounded-lg border border-warning bg-warning-subtle p-4 hover:brightness-95">
          <Icon name="edit_note" size={24} className="text-warning" />
          <span className="flex-1 text-body text-ink">
            <span className="font-semibold">{`${inbox.changes.length} score change${inbox.changes.length === 1 ? "" : "s"} waiting for you`}</span>
            {` · ${inbox.changes.map((c) => `${c.course.code} · ${c.student.fullName}`).join("; ")}`}
          </span>
          <span className="text-label text-brand">Review</span>
        </Link>
      ) : null}
      {inbox.groups.length ? (
        inbox.groups.map((g) => (
          <section key={g.key} aria-label={g.label} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h2 className="text-h4 text-ink">{g.label}</h2>
                <p className="text-body text-ink-2">{`${g.summary} · ${g.students.toLocaleString("en-NG")} students`}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {g.department && (inbox.step === "HOD" || inbox.step === "FACULTY_BOARD") ? (
                  <Link href={`/staff/results/broadsheet?departmentId=${g.department.id}`} className="inline-flex min-h-12 items-center gap-1 px-2 text-label text-brand hover:underline md:min-h-0">
                    <Icon name="article" size={20} /> Broadsheet
                  </Link>
                ) : null}
                {inbox.step === "DIRECTOR" && g.faculty ? (
                  <Link href={`/staff/results/summary?facultyId=${g.faculty.id}`} className="inline-flex min-h-12 items-center gap-1 px-2 text-label text-brand hover:underline md:min-h-0">
                    <Icon name="bar_chart" size={20} /> Departments
                  </Link>
                ) : null}
                <ReturnSheets sheets={g.sheets.map((s) => ({ id: s.id, code: s.course.code, lecturer: s.lecturer }))} buttonLabel={g.sheets.length === 1 ? "Return…" : "Return some…"} />
                <BulkApprove
                  semesterId={semesterId}
                  departmentId={inbox.step === "DIRECTOR" ? undefined : g.department?.id}
                  facultyId={inbox.step === "DIRECTOR" ? g.faculty?.id : undefined}
                  label={inbox.step === "DIRECTOR" ? g.faculty?.name ?? g.label : g.department?.name ?? g.label}
                  count={g.sheets.length}
                  students={g.students}
                  next={next}
                />
              </div>
            </div>
            <DataTable
              caption={`Waiting in ${g.label}`}
              rows={g.sheets}
              rowKey={(s) => s.id}
              columns={[
                {
                  header: "Course",
                  cell: (s) => (
                    <Link href={`/staff/results/sheets/${s.id}`} className="font-semibold text-ink hover:underline">
                      <span className="font-mono">{s.course.code}</span> · {s.course.title}
                    </Link>
                  ),
                },
                { header: "Lecturer", cell: (s) => s.lecturer ?? "—" },
                { header: "Students", cell: (s) => String(s.students), numeric: true },
                { header: "Pass rate", cell: (s) => (s.passRate != null ? `${s.passRate}%` : "—"), numeric: true },
                { header: "Waiting", cell: (s) => s.waitingLabel ?? "—" },
                { header: "Flags", cell: (s) => (s.flags.length ? <span className="flex flex-wrap gap-1">{s.flags.map((f) => <Badge key={f} tone="warning">{f}</Badge>)}</span> : "—") },
              ]}
              rowAction={(s) => (
                <Link href={`/staff/results/sheets/${s.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                  Review
                </Link>
              )}
            />
          </section>
        ))
      ) : (
        <EmptyCard title="Nothing waiting for you" icon="task_alt">
          {`Course sheets show here when they reach ${inbox.stepLabel?.toLowerCase().replace("odel", "ODeL") ?? "your step"}. We email you when one arrives.`}
        </EmptyCard>
      )}
    </div>
  );
}
