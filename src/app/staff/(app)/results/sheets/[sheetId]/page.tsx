import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { ResultsSettings, Sheet } from "@/lib/types-b6";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { TextLink } from "@/components/ui/nav-bits";
import { nextAfter } from "@/components/results/inbox";
import { ScoreSheet } from "@/components/results/score-sheet";
import { Flash } from "@/components/results/flash";

export const metadata: Metadata = { title: "Score sheet" };

/** RS-02 … RS-08b one course's score sheet: the lecturer edits and submits; an approver reviews it at her step. */
export default async function SheetPage({ params, searchParams }: PageProps<"/staff/results/sheets/[sheetId]">) {
  const { sheetId } = await params;
  const sp = await searchParams;
  const [r, settings, role] = await Promise.all([apiGet<Sheet>(`/results/sheets/${sheetId}`).then(expectSession), apiGet<ResultsSettings>("/results/settings"), activeRole()]);
  if (!r.ok) return <LoadFailed result={r} what="the score sheet" />;
  const s = r.data;
  const back = role === "LECTURER" ? "/staff/results" : s.can.approve ? "/staff/results" : "/staff/results/sheets";
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href={back}>{role === "LECTURER" ? "← My result sheets" : s.can.approve ? "← Approvals" : "← Result sheets"}</TextLink>
        <PageHeader title={`${s.course.code} · ${s.course.title}`} subtitle={`${s.semester.label} · ${s.course.units} units · ${s.lecturer?.fullName ?? ""} · ${s.department?.name ?? ""}`} />
      </div>
      <Flash sp={sp} />
      <ScoreSheet key={`${s.id}-${s.status}-${s.timeline.length}`} initial={s} nextStep={nextAfter(settings.ok ? settings.data : null, s.step?.kind)} />
    </>
  );
}
