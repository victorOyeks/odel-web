import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import type { WeekDetail, WeekSummary } from "@/lib/types-b3";
import { CourseHeader, loadOffering } from "@/components/teach/header";
import { CourseBuilder } from "@/components/teach/builder";
import { SetDates } from "@/components/teach/overview";
import { LoadFailed } from "@/components/staff/load-state";

export const metadata: Metadata = { title: "Course content" };

/** T-03 content: weeks and their items; T-03d add week, T-03g edit week, T-03b/c link and page, T-04 uploads, T-03e/f/k/l/m item menu. */
export default async function CourseContent({ params, searchParams }: PageProps<"/staff/teaching/[offeringId]/content">) {
  const { offeringId } = await params;
  const sp = await searchParams;
  const l = await loadOffering(offeringId);
  if (!l.ok) return l.node;
  const o = l.o;
  const weeks = await apiGet<{ items: WeekSummary[] }>(`/content/offerings/${o.id}/weeks`);
  if (!weeks.ok) return <LoadFailed result={weeks} what="the weeks" />;
  const list = weeks.data.items;
  const wanted = typeof sp.week === "string" ? sp.week : null;
  const pick = list.find((w) => w.id === wanted) ?? [...list].reverse().find((w) => w.open) ?? list[0] ?? null;
  const week = pick ? await apiGet<WeekDetail>(`/content/weeks/${pick.id}`) : null;
  return (
    <>
      <CourseHeader
        o={o}
        tab="content"
        title="Content"
        subtitle="Weeks open to students on their date. Use the arrows to reorder items."
        actions={o.canEdit && list.length ? <SetDates offeringId={o.id} label="Set open dates" /> : undefined}
      />
      <CourseBuilder o={o} weeks={list} week={week?.ok ? week.data : null} />
    </>
  );
}
