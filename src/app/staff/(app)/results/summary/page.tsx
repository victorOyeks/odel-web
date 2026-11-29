import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Inbox, ResultsSettings, SheetList, Summary } from "@/lib/types-b6";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { TextLink } from "@/components/ui/nav-bits";
import { BulkApprove, ReturnSheets } from "@/components/results/approvals";
import { nextAfter } from "@/components/results/inbox";
import { ResultsTabs } from "@/components/results/tabs";
import { Flash } from "@/components/results/flash";

export const metadata: Metadata = { title: "Results summary" };

/** RS-12 the faculty board (departments of a faculty) · RS-13 the director (faculties): approve or return a whole row, open its broadsheet. */
export default async function SummaryPage({ searchParams }: PageProps<"/staff/results/summary">) {
  const sp = await searchParams;
  const role = await activeRole();
  const asked = typeof sp.facultyId === "string" ? sp.facultyId : "";
  const facultyId = asked || (role === "DEAN" ? "DEAN" : "");
  const [list, inbox, settings] = await Promise.all([
    apiGet<SheetList>("/results/sheets").then(expectSession),
    role === "DEAN" || role === "ODEL_DIRECTOR" ? apiGet<Inbox>("/results/approvals") : null,
    apiGet<ResultsSettings>("/results/settings"),
  ]);
  // the dean's own faculty: the faculty of the sheets she sees
  const deanFaculty = role === "DEAN" && inbox?.ok ? inbox.data.groups[0]?.faculty?.id : undefined;
  const fid = facultyId === "DEAN" ? deanFaculty ?? "" : facultyId;
  const r = await apiGet<Summary>(`/results/summary${fid ? `?facultyId=${fid}` : ""}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the summary" />;
  const d = r.data;
  const byDept = d.groupBy === "DEPARTMENT";
  const semesterId = list.ok ? list.data.semester?.id ?? "" : "";
  const next = nextAfter(settings.ok ? settings.data : null, inbox?.ok ? inbox.data.step : undefined);
  const groupFor = (id: string) => (inbox?.ok ? inbox.data.groups.find((g) => (byDept ? g.department?.id === id : g.faculty?.id === id)) : undefined);
  const canAct = (role === "DEAN" && byDept) || (role === "ODEL_DIRECTOR" && !byDept);
  return (
    <>
      <PageHeader title={byDept ? `Departments · ${d.rows.length ? "faculty summary" : ""}` : "Faculties · results summary"} subtitle={`${d.semester?.label ?? ""} · status is the least advanced course sheet of each row; "approved here" counts sheets past your step.`} />
      <ResultsTabs active="summary" />
      <Flash sp={sp} />
      {asked && role !== "DEAN" ? <TextLink href="/staff/results/summary">← All faculties</TextLink> : null}
      {d.totals ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ["Course sheets", String(d.totals.sheets), `${d.totals.approvedHere} approved past your step`],
            ["Students", d.totals.students.toLocaleString("en-NG"), byDept ? "in this faculty" : "this semester"],
            ["Pass rate", d.totals.passRate != null ? `${d.totals.passRate}%` : "—", "graded courses"],
            ["On probation", String(d.totals.probation), "CGPA below 1.00"],
          ].map(([k, v, sub]) => (
            <div key={k} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
              <span className="text-body-sm text-ink-2">{k}</span>
              <span className="text-h2 text-ink">{v}</span>
              <span className="text-body-sm text-ink-2">{sub}</span>
            </div>
          ))}
        </div>
      ) : null}
      {d.rows.length ? (
        <ul className="flex flex-col gap-3">
          {d.rows.map((x) => {
            const g = canAct ? groupFor(x.id) : undefined;
            return (
              <li key={x.id} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Link href={byDept ? `/staff/results/broadsheet?departmentId=${x.id}` : `/staff/results/summary?facultyId=${x.id}`} className="text-label-lg text-ink hover:underline">
                    {byDept ? `Department of ${x.name}` : x.name}
                  </Link>
                  <p className="text-body text-ink-2">{`${x.sheets} course sheets · ${x.approvedHere} past your step · ${x.students.toLocaleString("en-NG")} students · pass rate ${x.passRate != null ? `${x.passRate}%` : "—"} · ${x.probation} on probation`}</p>
                </div>
                <Badge tone={x.status.startsWith("SUBMITTED") ? "info" : x.status === "PUBLISHED" ? "brand" : x.status === "APPROVED" ? "success" : x.status === "RETURNED" ? "danger" : "neutral"}>{x.statusLabel}</Badge>
                {g ? (
                  <div className="flex flex-wrap gap-2">
                    <ReturnSheets sheets={g.sheets.map((s) => ({ id: s.id, code: s.course.code, lecturer: s.lecturer }))} buttonLabel={byDept ? "Return a department…" : "Return a faculty…"} />
                    <BulkApprove semesterId={semesterId} departmentId={byDept ? x.id : undefined} facultyId={byDept ? undefined : x.id} label={x.name} count={g.sheets.length} students={g.students} next={next} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyCard title="No result sheets yet" icon="bar_chart">
          Rows appear once lecturers have result sheets this semester.
        </EmptyCard>
      )}
    </>
  );
}
