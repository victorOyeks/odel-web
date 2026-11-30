import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { pc } from "@/lib/b7";
import type { CourseDetail } from "@/lib/types-b7";
import { BarList, Facts, StatCard, StatGrid } from "@/components/b7/bits";
import { DashFailed, DashHeader, dashRole } from "@/components/b7/dash";
import { MessageStaff } from "@/components/centre/message";
import { Card } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Course in detail" };

/** DR-03b a course across every centre: lecturer and HOD, content by week, live classes held, activity by centre, pass rate. */
export default async function DashCourse({ params }: PageProps<"/staff/dashboard/courses/[courseId]">) {
  const { courseId } = await params;
  const dr = await dashRole();
  if (!dr.ok) return dr.page;
  const res = await apiGet<CourseDetail>(`/reporting/courses/${courseId}`).then(expectSession);
  if (!res.ok) return <DashFailed result={res} what="the course" />;
  const d = res.data;
  const c = d.course;
  return (
    <>
      <TextLink href="/staff/dashboard/courses">← Course readiness</TextLink>
      <DashHeader
        title={`${c.code} · ${c.title}`}
        subtitle={`${c.students.toLocaleString("en-NG")} students`}
        computedAt={d.computedAt}
        actions={
          dr.canMessage ? (
            <>
              {c.lecturer ? <MessageStaff to="LECTURER" courseId={c.courseId} toLabel={`${c.lecturer.name} (lecturer, ${c.code})`} hodName={c.hod?.name} label="Message lecturer" /> : null}
              {c.hod ? <MessageStaff to="HOD" courseId={c.courseId} toLabel={`${c.hod.name} (HOD, ${c.code})`} label="Message HOD" /> : null}
            </>
          ) : null
        }
      />
      {c.noContent2Weeks ? <p className="rounded-md bg-warning-subtle p-3 text-body text-warning-ink">{c.lastContent ? `No new content for two weeks. The last was ${c.lastContent.label}.` : "No content has been added to this course yet."}</p> : null}
      <StatGrid>
        <StatCard label="Content" icon="menu_book" value={c.contentThisWeek ? "This week" : c.lastContent?.label ?? "None"} tone={c.noContent2Weeks ? "warning" : "neutral"} />
        <StatCard label="Live classes held" icon="videocam" value={`${d.live.held} of ${d.live.scheduled}`} sub={d.live.attendancePercent != null ? `Attendance ${d.live.attendancePercent}%` : undefined} />
        <StatCard label="Pass rate" icon="task_alt" value={pc(d.passRate)} sub="Last published semester" />
        <StatCard label="Results" icon="fact_check" value={c.results?.label ?? "—"} />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Staff">
          <Facts items={[{ label: "Lecturer", value: c.lecturer?.name ?? "No lecturer yet" }, { label: "HOD", value: c.hod?.name ?? "—" }]} />
        </Card>
        <Card title="Content by week">
          {d.weeks.length ? null : <p className="text-body text-ink-2">No weeks are set up for this course yet. The lecturer adds them on Course content.</p>}
          <ul className="flex flex-col divide-y divide-line">
            {d.weeks.map((w) => (
              <li key={w.number} className="flex items-center justify-between gap-3 py-2 text-body">
                <span>
                  Week {w.number}
                  {w.title && w.title !== `Week ${w.number}` ? ` · ${w.title}` : ""}
                  {w.opensOn ? <span className="text-ink-2"> · opens {w.opensOn}</span> : null}
                </span>
                {w.items ? <Badge tone="success">{`${w.items} items`}</Badge> : <Badge tone={w.opened ? "warning" : "neutral"}>{w.opened ? "Empty" : "Not open yet"}</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card title="Weekly active by centre">
        <BarList caption="Weekly active by centre for this course" items={d.byCentre.map((x) => ({ key: x.centreId, label: `${x.name} · ${x.students}`, value: x.weeklyActivePercent ?? 0, href: `/staff/dashboard/centres/${x.centreId}` }))} />
        <p className="text-body-sm text-ink-2">
          <Link href="/staff/dashboard/centres" className="text-brand hover:underline">
            All centres
          </Link>
        </p>
      </Card>
    </>
  );
}
