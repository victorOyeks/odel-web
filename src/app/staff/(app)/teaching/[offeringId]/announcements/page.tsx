import type { Metadata } from "next";
import { apiGet, getSession } from "@/lib/api/server";
import type { Announcement, ProgressList } from "@/lib/types-b3";
import { CourseHeader, loadOffering } from "@/components/teach/header";
import { Announcements } from "@/components/teach/announcements";
import { LoadFailed } from "@/components/staff/load-state";

export const metadata: Metadata = { title: "Announcements" };

/** T-05 announcements (and T-05b, opened from T-07 "Message inactive students"). */
export default async function CourseAnnouncements({ params, searchParams }: PageProps<"/staff/teaching/[offeringId]/announcements">) {
  const { offeringId } = await params;
  const sp = await searchParams;
  const l = await loadOffering(offeringId);
  if (!l.ok) return l.node;
  const o = l.o;
  const [list, students, session] = await Promise.all([
    apiGet<{ items: Announcement[] }>(`/content/offerings/${o.id}/announcements`),
    o.canEdit ? apiGet<ProgressList>(`/content/offerings/${o.id}/progress`) : null,
    getSession(),
  ]);
  if (!list.ok) return <LoadFailed result={list} what="the announcements" />;
  const aud = sp.audience === "INACTIVE" || sp.audience === "STUDENTS" ? sp.audience : null;
  return (
    <>
      <CourseHeader o={o} tab="announcements" title="Announcements" subtitle="Students get each one in the bell, as a push and (if you choose) by email." />
      <Announcements offeringId={o.id} code={o.course.code} canEdit={o.canEdit} me={session?.roles.find((r) => r.id === session.activeRoleId)?.role === "ODEL_ADMIN" ? "" : (session?.user.fullName ?? "-")} items={list.data.items} students={students?.ok ? students.data.items : []} initialAudience={aud} />
    </>
  );
}
