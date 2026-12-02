import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { AttendanceList, LiveClass, NameToCheck } from "@/lib/types-b4";
import { LoadFailed, EmptyCard } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";
import { SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks } from "@/components/ui/nav-bits";
import { AttendanceTools, ChangeButton, NamesToCheck } from "@/components/live/attendance";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { CentreSwitcher, myCentres } from "@/components/staff-b2/centre-switcher";

export const metadata: Metadata = { title: "Attendance" };

const FILTERS = ["ALL", "PRESENT", "ABSENT", "LATE", "CHANGED"] as const;

/** LC-06 attendance for one class (LC-06b names to check, LC-06c/d change with a reason, CSV upload for pasted-link classes). */
export default async function AttendancePage({ params, searchParams }: PageProps<"/staff/live-classes/[classId]/attendance">) {
  const { classId } = await params;
  const sp = await searchParams;
  const status = typeof sp.status === "string" && (FILTERS as readonly string[]).includes(sp.status) ? sp.status : "ALL";
  const q = typeof sp.q === "string" ? sp.q : "";
  const centreId = typeof sp.centreId === "string" ? sp.centreId : "";
  const cls = await apiGet<LiveClass>(`/live/classes/${classId}`).then(expectSession);
  if (!cls.ok) return <LoadFailed result={cls} what="the class" />;
  const c = cls.data;
  const p = new URLSearchParams({ status, ...(q ? { q } : {}), ...(centreId ? { centreId } : {}) });
  const [list, names, all, my] = await Promise.all([
    apiGet<AttendanceList>(`/live/classes/${classId}/attendance?${p}`),
    apiGet<{ items: NameToCheck[] }>(`/live/classes/${classId}/attendance/names`),
    // Everyone on the list, for matching a name that has no suggestion (absent students first: they are the likely ones).
    status === "ALL" && !q && !centreId ? Promise.resolve(null) : apiGet<AttendanceList>(`/live/classes/${classId}/attendance?status=ALL`),
    activeRole().then(myCentres),
  ]);
  if (!list.ok) return <LoadFailed result={list} what="the attendance" />;
  const a = list.data;
  const hasData = a.status === "READY" || a.counts.present + a.counts.absent > 0;
  const href = (s: string, centre = centreId) =>
    `/staff/live-classes/${classId}/attendance?${new URLSearchParams({ ...(s !== "ALL" ? { status: s } : {}), ...(q ? { q } : {}), ...(centre ? { centreId: centre } : {}) })}`.replace(/\?$/, "");
  const label: Record<string, string> = { ALL: `All ${a.counts.all}`, PRESENT: `Present ${a.counts.present}`, ABSENT: `Absent ${a.counts.absent}`, LATE: `Late ${a.counts.late}`, CHANGED: `Changed ${a.counts.changed}` };
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-body-sm text-ink-2">
        <Link href="/staff/live-classes" className="font-semibold text-brand hover:underline">
          Live classes
        </Link>{" "}
        ›{" "}
        <Link href={`/staff/live-classes/${c.id}`} className="font-semibold text-brand hover:underline">
          {c.course.code} · {c.title}
        </Link>{" "}
        › Attendance
      </nav>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-h2 text-ink">
            Attendance · {c.course.code} · {c.title}
          </h1>
          <p className="text-body text-ink-2">
            {c.whenLabel}
            {a.source ? ` · from ${a.source === "MEET" ? "Google Meet" : "the uploaded participant list"}` : ""}. {a.rule}
          </p>
        </div>
        <AttendanceTools c={c} hasData={hasData} />
      </div>
      {c.state !== "ENDED" ? <Banner tone="info" title="The class has not ended yet">Attendance comes in after the class ends.</Banner> : null}
      {a.status === "COLLECTING" ? <Banner tone="info" title="Collecting from Meet">We ask Meet every 10 minutes after the class. This can take up to an hour; you can leave this page.</Banner> : null}
      {a.status === "NOT_AVAILABLE" && c.mode !== "LINK" ? (
        <Banner tone="warning" title="Meet gave no attendance for this class">
          A personal Google account does not give a participant report. Upload the participant list from Meet, Teams or Zoom instead.
        </Banner>
      ) : null}
      {c.mode === "LINK" && !hasData && c.state === "ENDED" ? (
        <Banner tone="info" title="Upload the participant list">
          This class used a pasted link, so attendance comes from the meeting&apos;s participant list. In Teams: Attendance → Download. In Zoom: Reports → Usage → Participants → Export.
        </Banner>
      ) : null}
      {names.ok ? <NamesToCheck c={c} names={names.data.items} everyone={[...((all?.ok ? all.data : a).items)].sort((x, y) => (x.status === y.status ? x.fullName.localeCompare(y.fullName) : x.status === "ABSENT" ? -1 : 1))} /> : null}
      {hasData || q || status !== "ALL" || centreId ? (
        <>
          <CentreSwitcher centres={my} active={centreId} href={(id) => href(status, id)} />
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="flex-1">
              <ChipLinks label="Show" active={status} chips={FILTERS.map((f) => ({ key: f, label: label[f], href: href(f) }))} />
            </div>
            <LiveSearchForm action={`/staff/live-classes/${classId}/attendance`} label="Find a student">
              {status !== "ALL" ? <input type="hidden" name="status" value={status} /> : null}
              {centreId ? <input type="hidden" name="centreId" value={centreId} /> : null}
              <SearchBox defaultValue={q} placeholder="Name or matric number" label="Find a student" />
            </LiveSearchForm>
          </div>
          {a.items.length ? (
            <DataTable
              caption="Attendance"
              rows={a.items}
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
                { header: "Joined", cell: (r) => r.joinedLabel ?? "—" },
                { header: "Left", cell: (r) => r.leftLabel ?? "—" },
                { header: "Time in class", cell: (r) => (r.minutes ? `${r.minutes} min` : "—") },
                {
                  header: "Status",
                  cell: (r) => (
                    <span className="flex flex-col items-start gap-1">
                      <Badge tone={r.status === "PRESENT" ? "success" : "danger"}>{r.late && r.status === "PRESENT" ? `${r.statusLabel} · late` : r.statusLabel}</Badge>
                      {r.changed ? (
                        <span className="text-body-sm text-ink-2" title={r.changed.reason}>
                          Changed by {r.changed.by}: {r.changed.reason}
                        </span>
                      ) : null}
                    </span>
                  ),
                },
              ]}
              rowAction={(r) => <ChangeButton c={c} row={r} />}
            />
          ) : (
            <EmptyCard title="No student matches" icon="person_search">
              {q ? "Check the spelling, or search by matric number." : "No students with this status."}
            </EmptyCard>
          )}
        </>
      ) : c.state === "ENDED" && a.status !== "COLLECTING" && a.status !== "NOT_AVAILABLE" && c.mode !== "LINK" ? (
        <EmptyCard title="No attendance yet" icon="groups">
          Attendance appears here when Meet has the participant report, or after you upload the participant list.
        </EmptyCard>
      ) : null}
    </>
  );
}
