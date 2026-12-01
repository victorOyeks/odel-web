import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Extension } from "@/lib/types-b8";
import { Extensions } from "@/components/assessments/extensions";
import { AssessmentHeader, loadAssessment } from "@/components/assessments/headers";
import { LoadFailed } from "@/components/staff/load-state";

export const metadata: Metadata = { title: "More time" };

/** MK-04 / MK-04b requests for more time, and more time given without a request. */
export default async function ExtensionsPage({ params }: PageProps<"/staff/assessments/[id]/extensions">) {
  const { id } = await params;
  const r = await loadAssessment(id);
  if (!r.ok) return <LoadFailed result={r} what="this assignment" />;
  const a = r.data;
  const list = await apiGet<{ items: Extension[] }>(`/assessments/${id}/extensions`).then(expectSession);
  return (
    <>
      <AssessmentHeader a={a} tab="extensions" marker={a.can.mark && !a.can.release} />
      {list.ok ? <Extensions key={list.data.items.map((e) => e.id + e.status).join("|")} assessmentId={id} items={list.data.items} canDecide={a.can.release} /> : <LoadFailed result={list} what="the requests for more time" />}
    </>
  );
}
