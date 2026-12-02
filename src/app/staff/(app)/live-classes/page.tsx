import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { RECORDING_TONE, STATE_TONE } from "@/lib/b4";
import type { ByStudent, GoogleStatus, LiveClass, LiveClassList, LiveCourses } from "@/lib/types-b4";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, TabLinks } from "@/components/ui/nav-bits";
import { GOOGLE_ERRORS, GoogleCard } from "@/components/live/google-card";
import { ScheduleButton } from "@/components/live/schedule";
import { StartButton } from "@/components/live/class-actions";

export const metadata: Metadata = { title: "Live classes" };

type Tab = "upcoming" | "past" | "attendance";

/** LC-01 / LC-01b / LC-01c Live classes (upcoming, past) and LC-07 attendance by student, with the Google card (LC-02b). */
export default async function LiveClassesPage({ searchParams }: PageProps<"/staff/live-classes">) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const tab: Tab = str("tab") === "past" ? "past" : str("tab") === "attendance" ? "attendance" : "upcoming";
  const courseId = str("courseId");
  const q = str("q");
  const role = await activeRole();
  const lecturer = role === "LECTURER";
  const scheduler = lecturer || role === "ODEL_ADMIN";
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    Object.entries({ courseId, ...extra }).forEach(([k, v]) => v && p.set(k, v));
    return p.size ? `?${p}` : "";
  };
  const [list, courses, google, by] = await Promise.all([
    apiGet<LiveClassList>(`/live/classes${qs({ tab: tab === "past" ? "past" : "upcoming" })}`).then(expectSession),
    apiGet<LiveCourses>("/live/courses"),
    lecturer ? apiGet<GoogleStatus>("/live/google") : Promise.resolve(null),
    tab === "attendance" ? apiGet<ByStudent>(`/live/attendance/by-student${qs({ q })}`) : Promise.resolve(null),
  ]);
  if (!list.ok) return <LoadFailed result={list} what="the live classes" />;
  const d = list.data;
  const cs = courses.ok ? courses.data : { semester: null, items: [] };
  const g = google?.ok ? google.data : null;
  const googleFlash = str("google");
  const base = (t: Tab, cid = courseId) => `/staff/live-classes?${new URLSearchParams({ ...(t !== "upcoming" ? { tab: t } : {}), ...(cid ? { courseId: cid } : {}) })}`.replace(/\?$/, "");

  return (
    <>
      <PageHeader title="Live classes" subtitle={d.subtitle} actions={scheduler ? <ScheduleButton courses={cs} google={g} courseId={courseId || undefined} /> : undefined} />
      {googleFlash === "connected" ? <Banner tone="success" title="Google connected">New Meet classes get their link from your Google Calendar.</Banner> : null}
      {googleFlash === "error" ? <Banner tone="danger" title="Google is not connected">{GOOGLE_ERRORS[str("reason")] ?? "Something went wrong with Google. Press Connect Google to try again."}</Banner> : null}
      {str("done") ? <Banner tone="success" title={str("done")} /> : null}
      <div className="grid gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <TabLinks
            label="Live classes"
            active={tab}
            tabs={[
              { key: "upcoming", label: `Upcoming (${d.counts.upcoming})`, href: base("upcoming") },
              { key: "past", label: `Past (${d.counts.past})`, href: base("past") },
              { key: "attendance", label: "Attendance by student", href: base("attendance") },
            ]}
          />
          {cs.items.length > 1 ? (
            <ChipLinks
              label="Course"
              active={courseId || "all"}
              chips={[{ key: "all", label: "All my courses", href: base(tab, "") }, ...cs.items.map((c) => ({ key: c.courseId, label: c.code, href: base(tab, c.courseId) }))]}
            />
          ) : null}
          {tab === "attendance" ? <ByStudentView by={by} courseId={courseId} q={q} courses={cs} /> : <ClassTable items={d.items} tab={tab} scheduler={scheduler} />}
        </div>
        <aside className={`flex flex-col gap-4 ${g && g.status !== "CONNECTED" ? "order-first xl:order-none" : ""}`}>
          {g ? <GoogleCard google={g} /> : null}
          {!lecturer && scheduler ? (
            <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:p-5">
              <h2 className="text-h4 text-ink">Scheduling for a course</h2>
              <p className="text-body text-ink-2">A Google Meet class uses the course lecturer&apos;s connected Google account. If they have not connected it, paste a meeting link instead.</p>
            </section>
          ) : null}
          <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <h2 className="text-h4 text-ink">What students get</h2>
            <ul className="flex flex-col gap-2 text-body text-ink-2">
              {[
                ["notifications", "New class: push, bell and email"],
                ["schedule", "1 day and 30 minutes before: push, bell and email"],
                ["videocam", "Join opens 10 minutes before the start"],
                ["event", "Moved or cancelled: told at once"],
                ["movie", "The recording on the course page, usually within a day"],
              ].map(([i, t]) => (
                <li key={t} className="flex gap-2">
                  <Icon name={i as "event"} size={20} className="mt-0.5 text-icon-2" />
                  {t}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}

function ClassTable({ items, tab, scheduler }: { items: LiveClass[]; tab: "upcoming" | "past"; scheduler: boolean }) {
  if (!items.length)
    return (
      <EmptyCard title={tab === "upcoming" ? "No classes coming up" : "No past classes yet"} icon="videocam">
        {tab === "upcoming" ? (scheduler ? "Press Schedule a class to set up one class or a weekly series. Students are told and reminded for you." : "Classes appear here when the lecturer schedules them.") : "Classes appear here once they have ended, with attendance and the recording."}
      </EmptyCard>
    );
  const when = (c: LiveClass) => (
    <Link href={`/staff/live-classes/${c.id}`} className={`font-semibold hover:underline ${c.status === "CANCELLED" ? "text-ink-3 line-through" : "text-ink"}`}>
      {c.whenLabel}
    </Link>
  );
  const what = (c: LiveClass) => (
    <span className="flex flex-col">
      <span>
        <span className="font-mono">{c.course.code}</span> ·{" "}
        <Link href={`/staff/live-classes/${c.id}`} className="font-semibold text-brand hover:underline">
          {c.title}
        </Link>
      </span>
      <span className="text-body-sm text-ink-2">
        {c.modeLabel}
        {c.ofCount > 1 ? ` · class ${c.number} of ${c.ofCount}` : ""}
      </span>
    </span>
  );
  if (tab === "past")
    return (
      <DataTable
        caption="Past classes"
        rows={items}
        rowKey={(c) => c.id}
        columns={[
          { header: "When", cell: when },
          { header: "Class", cell: what },
          {
            header: "Attended",
            cell: (c) =>
              c.status === "CANCELLED" ? <Badge tone="danger">Cancelled</Badge> : c.attendance?.status === "READY" ? `${c.attendance.present} of ${c.attendance.total}` : c.attendance?.status === "NOT_AVAILABLE" ? <Badge tone="warning">Upload the list</Badge> : c.attendance?.status === "COLLECTING" ? <Badge tone="info">Collecting</Badge> : "—",
          },
          { header: "Recording", cell: (c) => (c.recording && c.status !== "CANCELLED" && c.recording.status !== "NONE" ? <Badge tone={RECORDING_TONE[c.recording.status]}>{c.recording.statusLabel}</Badge> : "—") },
        ]}
        rowAction={(c) => (
          <Link href={`/staff/live-classes/${c.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
            Open
          </Link>
        )}
        footer={<p className="text-body-sm text-ink-2">A Meet recording shows &quot;Being prepared&quot; for a while after the class, then &quot;On the course page&quot;.</p>}
      />
    );
  return (
    <DataTable
      caption="Upcoming classes"
      rows={items}
      rowKey={(c) => c.id}
      columns={[
        { header: "When", cell: when },
        { header: "Class", cell: what },
        { header: "Students", cell: (c) => c.students.toLocaleString("en-NG"), numeric: true },
        {
          header: "Status",
          cell: (c) =>
            c.status === "CANCELLED" ? <Badge tone="danger">Cancelled</Badge> : c.linkStatus === "FAILED" ? <Badge tone="danger">Meet link failed</Badge> : c.moved ? <Badge tone="info">{`Moved · ${c.stateLabel}`}</Badge> : <Badge tone={STATE_TONE[c.state]}>{c.stateLabel}</Badge>,
        },
      ]}
      rowAction={(c) =>
        c.canStart && c.status !== "CANCELLED" && c.linkStatus === "READY" && (c.state === "STARTING_SOON" || c.state === "LIVE") ? (
          <StartButton c={c} size="sm" label={c.state === "LIVE" ? "Open Meet again" : "Start"} />
        ) : (
          <Link href={`/staff/live-classes/${c.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
            Open
          </Link>
        )
      }
    />
  );
}

function ByStudentView({ by, courseId, q, courses }: { by: Awaited<ReturnType<typeof apiGet<ByStudent>>> | null; courseId: string; q: string; courses: LiveCourses }) {
  const search = (
    <LiveSearchForm action="/staff/live-classes" label="Find a student" className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <input type="hidden" name="tab" value="attendance" />
      {courses.items.length ? (
        <FilterSelect label="Course" name="courseId" defaultValue={courseId}>
          <option value="">All my courses</option>
          {courses.items.map((c) => (
            <option key={c.courseId} value={c.courseId}>
              {c.code}
            </option>
          ))}
        </FilterSelect>
      ) : null}
      <SearchBox defaultValue={q} placeholder="Name or matric number" label="Find a student" />
    </LiveSearchForm>
  );
  if (!by || !by.ok) return <>{search}<LoadFailed result={by ?? { ok: false, status: 0, error: { error: "network" } }} what="attendance" /></>;
  const d = by.data;
  return (
    <>
      {search}
      <p className="text-body text-ink-2">
        {d.classesHeld} class{d.classesHeld === 1 ? "" : "es"} held · present = 30 minutes or more, a rule set by the ODeL office · flagged under 50%
      </p>
      {d.items.length ? (
        <DataTable
          caption="Attendance by student"
          rows={d.items}
          rowKey={(r) => r.studentId}
          columns={[
            {
              header: "Student",
              cell: (r) => (
                <span className="flex flex-col">
                  <span className="font-semibold">{r.fullName}</span>
                  <span className="font-mono text-body-sm text-ink-2">{r.matricNumber}</span>
                </span>
              ),
            },
            { header: "Centre", cell: (r) => r.centre ?? "—" },
            { header: "Attended", cell: (r) => r.label },
            { header: "Flag", cell: (r) => (r.flag ? <Badge tone="danger">Under 50%</Badge> : r.percent >= 75 ? <Badge tone="success">Good</Badge> : <Badge tone="warning">Watch</Badge>), hideOnCard: false },
          ]}
        />
      ) : (
        <EmptyCard title={q ? "No student matches" : "No attendance yet"} icon="groups">
          {q ? "Check the spelling, or search by matric number." : "Attendance appears here after the first class has ended and its attendance is in."}
        </EmptyCard>
      )}
    </>
  );
}
