import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { SeatingView } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { TextLink } from "@/components/ui/nav-bits";
import { Seating } from "@/components/exams/seats";

export const metadata: Metadata = { title: "Give seats" };

/** CO-02 / CO-02b / CO-02c / CO-03 */
export default async function SeatingPage({ params }: PageProps<"/staff/exam-seats/[slotId]/[centreId]">) {
  const { slotId, centreId } = await params;
  const r = await apiGet<SeatingView>(`/cbt/slots/${slotId}/centres/${centreId}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the seats" />;
  const v = r.data;
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href="/staff/exam-seats">← Exam seats</TextLink>
        <PageHeader title={`${v.slot.course.code} · ${v.slot.label}`} subtitle={`${v.centre.name} · seats by matric order into working computers (A-01 …). Confirm to send every candidate a slip with a slip code.`} />
      </div>
      <Seating view={v} />
    </>
  );
}
