import type { Metadata } from "next";
import { apiGet, getSession } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import type { Group, GroupMembers as Members } from "@/lib/types-b9";
import { Updated } from "@/components/b7/client-bits";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager, TabLinks, TextLink } from "@/components/ui/nav-bits";
import { GroupMembers } from "@/components/support/groups";

export const metadata: Metadata = { title: "Group" };

/** FG-01b all students, FG-02 inactive, FG-02b nobody inactive; FG-03 message them (inactive, all, or ticked). */
export default async function GroupPage({ params, searchParams }: PageProps<"/staff/groups/[courseId]/[centreId]">) {
  const [{ courseId, centreId }, sp, session] = await Promise.all([params, searchParams, getSession()]);
  const role = session?.roles.find((r) => r.id === session.activeRoleId)?.role;
  const activity = one(sp, "activity") === "INACTIVE" ? "INACTIVE" : "";
  const q = one(sp, "q");
  const page = Number(one(sp, "page")) || 0;
  const base = `/staff/groups/${courseId}/${centreId}`;
  const [res, groups] = await Promise.all([apiGet<Members>(`/support/groups/${courseId}/centres/${centreId}/students${qs({ activity, q, page, size: 25 })}`).then(expectSession), apiGet<{ items: Group[] }>("/support/groups")]);
  const g = groups.ok ? groups.data.items.find((x) => x.course.id === courseId && x.centre.id === centreId) : undefined;
  const label = g ? `${g.course.code} · ${g.centre.name}` : "This group";
  if (!res.ok)
    return (
      <>
        <TextLink href="/staff/groups">← My groups</TextLink>
        <LoadFailed result={res} what="the group" />
      </>
    );
  const d = res.data;
  return (
    <>
      <TextLink href="/staff/groups">← My groups</TextLink>
      <PageHeader title={label} subtitle={g?.course.title} />
      <Updated computedAt={d.computedAt} />
      <TabLinks
        label="Students"
        active={activity || "ALL"}
        tabs={[
          { key: "ALL", label: `All students (${d.counts?.all ?? d.total})`, href: base },
          { key: "INACTIVE", label: d.activityAvailable ? `Inactive (${d.counts?.inactive ?? 0})` : "Inactive", href: `${base}?activity=INACTIVE` },
        ]}
      />
      {!d.activityAvailable ? <p className="rounded-lg bg-warning-subtle p-4 text-body text-ink">{d.emptyMessage ?? "Activity is being worked out. Try again soon."} You can still message the whole group.</p> : null}
      <LiveSearchForm action={base} label="Search students" className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {activity ? <input type="hidden" name="activity" value={activity} /> : null}
        <SearchBox defaultValue={q} placeholder="Search name or matric number" label="Search students" />
      </LiveSearchForm>
      {d.items.length ? (
        <>
          <GroupMembers key={`${activity}-${q}-${page}`} items={d.items} courseId={courseId} centreId={centreId} groupLabel={label} inactiveCount={d.counts?.inactive} allCount={d.counts?.all ?? d.total} activityAvailable={d.activityAvailable} canWrite={role === "FACILITATOR" || role === "ODEL_ADMIN"} />
          <Pager page={page} size={d.size} total={d.total} href={(p) => `${base}${qs({ activity, q, page: p || null })}`} noun="students" />
        </>
      ) : (
        <EmptyCard title={activity === "INACTIVE" && d.activityAvailable && !q ? "Nobody inactive" : "No students to show"} icon="groups">
          {q ? `Nobody matches “${q}”.` : (d.emptyMessage ?? "No students are registered for this course at this centre yet.")}
        </EmptyCard>
      )}
    </>
  );
}
