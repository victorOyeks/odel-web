import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import type { CourseList, CourseRow } from "@/lib/types-b7";
import { DownloadButton } from "@/components/b7/client-bits";
import { DashFailed, DashHeader, dashRole } from "@/components/b7/dash";
import { MessageStaff } from "@/components/centre/message";
import { EmptyCard } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Course readiness" };

/** DR-03 course readiness with its chips; a row opens DR-03b; Message lecturer (DR-05) or HOD (DR-05c) when it has no lecturer. */
export default async function DashCourses({ searchParams }: PageProps<"/staff/dashboard/courses">) {
  const sp = await searchParams;
  const dr = await dashRole();
  if (!dr.ok) return dr.page;
  const filter = one(sp, "filter") || "ALL";
  const page = Number(one(sp, "page")) || 0;
  const res = await apiGet<CourseList>(`/reporting/courses${qs({ filter, q: one(sp, "q"), page, size: 25 })}`).then(expectSession);
  if (!res.ok) return <DashFailed result={res} what="course readiness" />;
  const d = res.data;
  const base = "/staff/dashboard/courses";
  const href = (f: string, p = 0) => `${base}${qs({ filter: f === "ALL" ? null : f, q: one(sp, "q") || null, page: p || null })}`;
  const k = d.counts;
  return (
    <>
      <DashHeader title="Course readiness" subtitle={`${k.all} courses this semester`} computedAt={d.computedAt} canRefresh={dr.canRefresh} actions={<DownloadButton path={`/reporting/reports/COURSES/download${qs({ format: "xlsx", filter: filter === "ALL" ? null : filter })}`} label="Export" />} />
      <ChipLinks
        label="Course readiness"
        active={filter}
        chips={[
          { key: "ALL", label: `All ${k.all}`, href: href("ALL") },
          { key: "CONTENT_THIS_WEEK", label: `Content this week ${k.contentThisWeek}`, href: href("CONTENT_THIS_WEEK") },
          { key: "NO_CONTENT", label: `No content for 2 weeks ${k.noContent}`, href: href("NO_CONTENT") },
          { key: "LIVE_THIS_WEEK", label: `Live class this week ${k.liveThisWeek}`, href: href("LIVE_THIS_WEEK") },
          { key: "NO_LIVE_THIS_WEEK", label: `No live class this week ${k.noLiveThisWeek}`, href: href("NO_LIVE_THIS_WEEK") },
          { key: "RESULTS_PENDING", label: `${d.resultsSemesterLabel ?? "Last semester"} results pending ${k.resultsPending}`, href: href("RESULTS_PENDING") },
          { key: "NO_LECTURER", label: `No lecturer ${k.noLecturer}`, href: href("NO_LECTURER") },
        ]}
      />
      <LiveSearchForm action={base} label="Find a course" className="flex">
        {filter !== "ALL" ? <input type="hidden" name="filter" value={filter} /> : null}
        <SearchBox placeholder="Course code, title or lecturer" label="Search courses" defaultValue={one(sp, "q")} />
      </LiveSearchForm>
      {d.items.length ? (
        <>
          <DataTable
            caption="Courses"
            rows={d.items}
            rowKey={(r) => r.courseId}
            columns={[
              { header: "Course", cell: (r) => <Link href={`${base}/${r.courseId}`} className="font-semibold text-ink hover:underline"><span className="font-mono">{r.code}</span> · {r.title}</Link> },
              { header: "Lecturer", cell: (r) => r.lecturer?.name ?? <span className="text-warning-ink">No lecturer yet</span> },
              { header: "Last content", cell: (r) => (r.noContent2Weeks ? <span className="font-semibold text-warning-ink">{r.lastContent?.label ?? "None"} · none for 2 weeks</span> : r.lastContent?.label ?? "None") },
              { header: "Live classes held", cell: (r) => r.liveLabel },
              { header: "Students", cell: (r) => r.students.toLocaleString("en-NG"), numeric: true },
              { header: "Results", cell: (r) => (r.results ? <Badge tone={r.results.status === "PUBLISHED" ? "success" : "warning"}>{r.results.label}</Badge> : "—") },
            ]}
            rowAction={dr.canMessage ? (r) => <MessageButton r={r} /> : undefined}
          />
          <Pager page={page} size={d.size} total={d.total} href={(p) => href(filter, p)} noun="courses" />
        </>
      ) : (
        <EmptyCard title="No courses match" icon="menu_book">
          Clear the search or choose All.
        </EmptyCard>
      )}
    </>
  );
}

function MessageButton({ r }: { r: CourseRow }) {
  return r.messageTo === "LECTURER" && r.lecturer ? (
    <MessageStaff to="LECTURER" courseId={r.courseId} toLabel={`${r.lecturer.name} (lecturer, ${r.code})`} hodName={r.hod?.name} label="Message lecturer" variant="ghost" />
  ) : (
    <MessageStaff to="HOD" courseId={r.courseId} toLabel={`${r.hod?.name ?? "The HOD"} (HOD, ${r.code})`} label="Message HOD" variant="ghost" />
  );
}
