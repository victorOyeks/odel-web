import type { Metadata } from "next";
import { CourseHeader, loadOffering } from "@/components/teach/header";
import { CopyCourse, SetDates } from "@/components/teach/overview";
import { Card } from "@/components/staff/load-state";
import { StatCard, StatGrid } from "@/components/staff-b2/bits";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Course overview" };

/** T-02 course overview; T-02b when the course is empty (copy last session's course or add the first week). */
export default async function CourseOverview({ params }: PageProps<"/staff/teaching/[offeringId]">) {
  const { offeringId } = await params;
  const l = await loadOffering(offeringId);
  if (!l.ok) return l.node;
  const o = l.o;
  const base = `/staff/teaching/${o.id}`;
  return (
    <>
      <CourseHeader o={o} tab="overview" title="Overview" />
      {o.copiedFrom ? <Banner tone="info" title={`Copied from ${o.copiedFrom.label}`}>Check each week&apos;s open date on the Content tab.</Banner> : null}
      {o.empty ? (
        <section className="flex flex-col items-start gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
          <h2 className="text-h4 text-ink">This course is empty</h2>
          <p className="text-body text-ink-2">
            {o.students.toLocaleString("en-NG")} students see “nothing here yet” until the first week has something ready.{" "}
            {o.canCopy ? "Start from last session's course, or add weeks one by one." : "Add the first week to start."}
          </p>
          {o.canEdit ? (
            <div className="flex flex-wrap gap-3">
              {o.canCopy ? <CopyCourse o={o} /> : null}
              <ButtonLink href={`${base}/content`} variant={o.canCopy ? "secondary" : "primary"} leadingIcon="add">
                Add the first week
              </ButtonLink>
            </div>
          ) : null}
        </section>
      ) : (
        <StatGrid>
          <StatCard icon="checklist" label="Weeks ready" value={`${o.weeksReady} of ${o.weeks}`} sub="have something students can open" />
          <StatCard icon="menu_book" label="Items" value={o.items.toLocaleString("en-NG")} />
          <StatCard icon="groups" label="Students" value={o.students.toLocaleString("en-NG")} sub="registered this semester" />
          <StatCard icon="task_alt" label="Content" value={`${o.contentComplete}%`} sub={o.contentLabel} />
        </StatGrid>
      )}
      {!o.empty ? <ProgressBar label="Content ready" value={o.contentComplete} /> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Outline" actions={o.canEdit ? <TextLink href={`${base}/settings`}>Edit in Settings</TextLink> : undefined}>
          <p className="text-body whitespace-pre-line text-ink">{o.outline || "No outline yet. Students see it under About."}</p>
          {o.objectives.length ? (
            <ul className="flex list-disc flex-col gap-1 pl-5 text-body text-ink">
              {o.objectives.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          ) : null}
        </Card>
        <Card title="Assessment">
          <p className="text-body text-ink">{o.assessment ?? "Set by the ODeL office."}</p>
          {o.canEdit && !o.empty ? (
            <div className="flex flex-wrap gap-3">
              <SetDates offeringId={o.id} />
              <ButtonLink href={`${base}/content`} variant="secondary">
                Open content
              </ButtonLink>
            </div>
          ) : null}
        </Card>
      </div>
    </>
  );
}
