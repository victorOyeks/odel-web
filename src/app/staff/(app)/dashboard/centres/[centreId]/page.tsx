import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { STATUS_TONE, one, pc, qs } from "@/lib/b7";
import type { CentreCourseList, CentreDetail, ReportStudentList } from "@/lib/types-b7";
import { StatCard, StatGrid, WeekLines } from "@/components/b7/bits";
import { DownloadButton } from "@/components/b7/client-bits";
import { CentreDetailTabs, DashFailed, DashHeader, dashRole } from "@/components/b7/dash";
import { ReportStudents } from "@/components/b7/report-students";
import { MessageStaff } from "@/components/centre/message";
import { Card, EmptyCard } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager, TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Centre in detail" };

/** DR-02 centre in detail (overview against all centres), DR-02b its courses, DR-02c its students (read only); DR-05b message the coordinator. */
export default async function DashCentre({ params, searchParams }: PageProps<"/staff/dashboard/centres/[centreId]">) {
  const [{ centreId }, sp] = await Promise.all([params, searchParams]);
  const dr = await dashRole();
  if (!dr.ok) return dr.page;
  const tab = one(sp, "tab") === "courses" ? "courses" : one(sp, "tab") === "students" ? "students" : "overview";
  const res = await apiGet<CentreDetail>(`/reporting/centres/${centreId}`).then(expectSession);
  if (!res.ok) return <DashFailed result={res} what="the centre" />;
  const d = res.data;
  const c = d.centre;
  const actions = (
    <>
      {dr.canMessage ? (c.coordinator ? <MessageStaff to="COORDINATOR" centreId={c.id} toLabel={`${c.coordinator.name} · ${c.name}`} label="Message the coordinator" /> : null) : null}
      <DownloadButton path={`/reporting/reports/STUDENTS/download?format=xlsx&centreId=${c.id}`} label="Export" />
      {dr.role === "ODEL_ADMIN" ? (
        <ButtonLink href={`/staff/centre?centre=${c.id}`} variant="ghost" size="sm">
          Open the centre&apos;s pages
        </ButtonLink>
      ) : null}
    </>
  );
  return (
    <>
      <TextLink href="/staff/dashboard/centres">← Centres</TextLink>
      <DashHeader title={c.name} subtitle={<span className="inline-flex flex-wrap items-center gap-2">{c.coordinatorLabel} <Badge tone={STATUS_TONE[c.status] ?? "neutral"}>{c.statusLabel}</Badge></span>} computedAt={d.computedAt} actions={actions} />
      <CentreDetailTabs id={c.id} active={tab} />
      {tab === "overview" ? <Overview d={d} /> : tab === "courses" ? <Courses id={c.id} sp={sp} /> : <Students id={c.id} sp={sp} />}
    </>
  );
}

function Overview({ d }: { d: CentreDetail }) {
  const k = d.cards;
  const c = d.centre;
  return (
    <>
      <StatGrid cols={5}>
        <StatCard label="Students" icon="groups" value={(k.students?.value ?? c.students).toLocaleString("en-NG")} href={`/staff/dashboard/centres/${c.id}?tab=students`} />
        <StatCard label="Fee paid" icon="payments" value={(k.feePaid?.value ?? 0).toLocaleString("en-NG")} sub={pc(k.feePaid?.percent)} href={`/staff/dashboard/students?centreId=${c.id}&fee=NOT_PAID`} subHref={null} />
        <StatCard label="Weekly active" icon="monitor_heart" value={pc(k.weeklyActive?.percent)} sub={k.weeklyActive?.programme != null ? `All centres ${k.weeklyActive.programme}%` : undefined} href={`/staff/dashboard/centres/${c.id}?tab=students&sort=lastActive`} tone={(k.weeklyActive?.percent ?? 100) < 50 ? "danger" : "neutral"} />
        <StatCard label="Inactive 14+ days" icon="person_off" value={k.inactive?.value ?? c.inactive} href={`/staff/dashboard/students?centreId=${c.id}&inactive=true`} />
        <StatCard label="Pass rate" icon="task_alt" value={pc(k.passRate?.value)} sub={k.passRate ? `Programme ${pc(k.passRate.programme)} · ${k.passRate.semesterLabel ?? ""}` : undefined} />
      </StatGrid>
      <Card title={`Weekly active · ${c.name} against all centres`}>
        <WeekLines caption={`Weekly active, ${c.name} against all centres`} lines={[{ label: c.name, points: d.trend?.centre ?? [] }, { label: "All centres", points: d.trend?.all ?? [], dashed: true }]} />
      </Card>
      <Card title="At this centre">
        <ul className="grid gap-2 sm:grid-cols-3">
          <li className="text-body">
            <span className="text-ink-2">Registered</span> <span className="font-mono font-semibold">{c.registered}</span>
          </li>
          <li className="text-body">
            <span className="text-ink-2">Computers</span> <span className="font-mono font-semibold">{c.computers}</span> in {c.rooms} rooms
          </li>
          <li className="text-body">
            <span className="text-ink-2">Help requests</span> arrive with the support queue
          </li>
        </ul>
      </Card>
    </>
  );
}

async function Courses({ id, sp }: { id: string; sp: Record<string, string | string[] | undefined> }) {
  const page = Number(one(sp, "page")) || 0;
  const res = await apiGet<CentreCourseList>(`/reporting/centres/${id}/courses${qs({ q: one(sp, "q"), page, size: 25 })}`);
  if (!res.ok) return <DashFailed result={res} what="the courses" />;
  const d = res.data;
  const action = `/staff/dashboard/centres/${id}`;
  return (
    <div className="flex flex-col gap-3">
      <LiveSearchForm action={action} label="Find a course" className="flex">
        <input type="hidden" name="tab" value="courses" />
        <SearchBox placeholder="Course code or title" label="Search courses" defaultValue={one(sp, "q")} />
      </LiveSearchForm>
      {d.items.length ? (
        <>
          <DataTable
            caption="Courses at this centre"
            rows={d.items}
            rowKey={(r) => r.courseId}
            columns={[
              { header: "Course", cell: (r) => <Link href={`/staff/dashboard/courses/${r.courseId}`} className="font-semibold text-ink hover:underline"><span className="font-mono">{r.code}</span> · {r.title}</Link> },
              { header: "Lecturer", cell: (r) => r.lecturer?.name ?? <span className="text-warning-ink">No lecturer yet</span> },
              { header: "Facilitator here", cell: (r) => r.facilitators.map((f) => f.name).join(", ") || "—" },
              { header: "Students here", cell: (r) => r.studentsHere, numeric: true },
              { header: "Weekly active", cell: (r) => pc(r.weeklyActivePercent), numeric: true },
              { header: "Live classes attended", cell: (r) => pc(r.liveAttendancePercent), numeric: true },
            ]}
          />
          <Pager page={page} size={d.size} total={d.total} href={(p) => `${action}${qs({ tab: "courses", q: one(sp, "q"), page: p || null })}`} noun="courses" />
        </>
      ) : (
        <EmptyCard title="No courses match" icon="menu_book">
          Clear the search.
        </EmptyCard>
      )}
    </div>
  );
}

async function Students({ id, sp }: { id: string; sp: Record<string, string | string[] | undefined> }) {
  const keys = ["programmeId", "fee", "registered", "inactive", "q", "sort", "page"];
  const params: Record<string, string> = Object.fromEntries(keys.map((k) => [k, one(sp, k)]).filter(([, v]) => v));
  const res = await apiGet<ReportStudentList>(`/reporting/students${qs({ centreId: id, sort: "lastActive", ...params, size: 25 })}`);
  if (!res.ok) return <DashFailed result={res} what="the students" />;
  return <ReportStudents d={res.data} action={`/staff/dashboard/centres/${id}`} params={params} keep={{ tab: "students" }} />;
}
