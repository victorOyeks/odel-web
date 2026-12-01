import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import type { ShortAnswerPage } from "@/lib/types-b8";
import { AssessmentHeader, loadAssessment } from "@/components/assessments/headers";
import { ShortAnswers } from "@/components/assessments/short-answers";
import { LoadFailed } from "@/components/staff/load-state";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Mark short answers" };

/** MK-05 short answers to mark (the lecturer, or the facilitator for his centres' students), MK-05b finish. */
export default async function ShortAnswersPage({ params, searchParams }: PageProps<"/staff/assessments/[id]/short-answers">) {
  const { id } = await params;
  const sp = await searchParams;
  const r = await loadAssessment(id);
  if (!r.ok) return <LoadFailed result={r} what="this quiz" />;
  const a = r.data;
  const show = one(sp, "show") || "to-mark";
  const page = Number(one(sp, "page")) || 0;
  const marked = show === "to-mark" ? "false" : show === "marked" ? "true" : "";
  const list = await apiGet<ShortAnswerPage>(`/assessments/${id}/short-answers${qs({ marked, page, size: 25 })}`).then(expectSession);
  const base = `/staff/assessments/${id}/short-answers`;
  const lecturer = a.can.edit || a.can.publish || a.can.release;
  return (
    <>
      <AssessmentHeader a={a} tab="short-answers" marker={a.can.mark && !lecturer} />
      {!list.ok ? (
        <LoadFailed result={list} what="the short answers" />
      ) : (
        <>
          <p className="text-body text-ink-2">{`${list.data.marked} of ${list.data.marked + list.data.toMark} short answers marked. The other questions were marked automatically.`}</p>
          <ChipLinks
            label="Show"
            active={show}
            chips={[
              { key: "to-mark", label: `To mark ${list.data.toMark}`, href: base },
              { key: "marked", label: `Marked ${list.data.marked}`, href: `${base}?show=marked` },
              { key: "all", label: "All", href: `${base}?show=all` },
            ]}
          />
          <ShortAnswers key={`${show}-${page}`} assessmentId={id} items={list.data.items} toMark={list.data.toMark} canMark={a.can.mark} />
          <Pager page={page} size={list.data.size} total={list.data.total} href={(p) => `${base}${qs({ show: show === "to-mark" ? null : show, page: p || null })}`} noun="answers" />
        </>
      )}
    </>
  );
}
