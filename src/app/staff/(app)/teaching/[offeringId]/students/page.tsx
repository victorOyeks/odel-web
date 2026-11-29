import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import type { ProgressList } from "@/lib/types-b3";
import { CourseHeader, loadOffering } from "@/components/teach/header";
import { ProgressTable } from "@/components/teach/progress";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { DownloadLink, qs } from "@/components/staff-b2/bits";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { ButtonLink } from "@/components/ui/button";
import { SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks } from "@/components/ui/nav-bits";
import { CentreSwitcher, myCentres } from "@/components/staff-b2/centre-switcher";

export const metadata: Metadata = { title: "Course students" };

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** T-07 students' progress (filters, live search, CSV); T-07b one student in a side panel. */
export default async function CourseStudents({ params, searchParams }: PageProps<"/staff/teaching/[offeringId]/students">) {
  const { offeringId } = await params;
  const sp = await searchParams;
  const l = await loadOffering(offeringId);
  if (!l.ok) return l.node;
  const o = l.o;
  const f = { filter: str(sp.filter) || "ALL", q: str(sp.q), centreId: str(sp.centreId) };
  const role = await activeRole();
  const [r, my] = await Promise.all([apiGet<ProgressList>(`/content/offerings/${o.id}/progress?${qs(f)}`), myCentres(role)]);
  if (!r.ok) return <LoadFailed result={r} what="the students' progress" />;
  const d = r.data;
  const base = `/staff/teaching/${o.id}/students`;
  const chip = (filter: string) => `${base}?${qs({ q: f.q, centreId: f.centreId, filter: filter === "ALL" ? "" : filter })}`;
  return (
    <>
      <CourseHeader
        o={o}
        tab="students"
        title="Students"
        subtitle={`Progress through the content. Inactive means no activity for 14 days.${role === "CENTRE_COORDINATOR" ? " You see the students of your centres." : ""}`}
        actions={
          <>
            <DownloadLink href={`/api/v1/content/offerings/${o.id}/progress.csv`}>Export</DownloadLink>
            {o.canEdit && d.counts.inactive ? (
              <ButtonLink href={`/staff/teaching/${o.id}/announcements?audience=INACTIVE`} leadingIcon="forum">
                {`Message inactive students (${d.counts.inactive})`}
              </ButtonLink>
            ) : null}
          </>
        }
      />
      <CentreSwitcher centres={my} active={f.centreId} href={(id) => `${base}?${qs({ q: f.q, filter: f.filter === "ALL" ? "" : f.filter, centreId: id })}`} />
      <ChipLinks
        label="Show"
        active={f.filter}
        chips={[
          { key: "ALL", label: `All ${d.counts.all}`, href: chip("ALL") },
          { key: "INACTIVE", label: `Inactive 14+ days (${d.counts.inactive})`, href: chip("INACTIVE") },
          { key: "BEHIND", label: `Behind schedule (${d.counts.behind})`, href: chip("BEHIND") },
          { key: "NOT_STARTED", label: `Not started (${d.counts.notStarted})`, href: chip("NOT_STARTED") },
        ]}
      />
      <LiveSearchForm action={base} label="Search students" className="flex">
        {f.filter !== "ALL" ? <input type="hidden" name="filter" value={f.filter} /> : null}
        {f.centreId ? <input type="hidden" name="centreId" value={f.centreId} /> : null}
        <SearchBox defaultValue={f.q} placeholder="Name or matric number" label="Search students" />
      </LiveSearchForm>
      {d.items.length ? (
        <ProgressTable offeringId={o.id} rows={d.items} caption={`${o.course.code} students`} />
      ) : (
        <EmptyCard title={d.counts.all ? "No students match" : "No students yet"} icon="groups">
          {d.counts.all ? "Try another filter or search." : `Students appear here when they register for ${o.course.code} this semester.`}
        </EmptyCard>
      )}
      <p className="text-body-sm text-ink-2">
        {d.videos} {d.videos === 1 ? "video" : "videos"} ready · {d.openWeeks} {d.openWeeks === 1 ? "week" : "weeks"} open with content. A video counts as watched at 90%.
      </p>
    </>
  );
}
