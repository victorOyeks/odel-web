import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { formatDate } from "@/lib/format";
import type { MarkingItem } from "@/lib/types-b8";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Marking" };

/** MK-00 everything the signed-in marker has to mark (one row per assignment and centre group); MK-00b nothing to mark. */
export default async function MarkingQueue() {
  const r = await apiGet<{ items: MarkingItem[] }>("/assessments/marking").then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="your marking" />;
  const items = r.data.items;
  const toMark = items.reduce((s, i) => s + i.toMark, 0);
  return (
    <>
      <PageHeader title="Marking" subtitle={toMark ? `${toMark} submission${toMark === 1 ? "" : "s"} to mark · marks reach students when the lecturer releases them` : "Assignments you mark, by centre group"} />
      {items.length && toMark ? null : <EmptyCard title="Nothing to mark" icon="task_alt">{items.length ? "Every submission in your groups has a mark. New uploads appear here." : "No assignments for your groups yet."}</EmptyCard>}
      {items.length ? (
        <ul className="flex flex-col gap-3">
          {items.map((i) => (
            <li key={`${i.assessmentId}-${i.centreId}`} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Link href={`/staff/assessments/${i.assessmentId}/submissions?centreId=${i.centreId}`} className="text-label-lg text-ink hover:underline">
                  {`${i.courseCode} · ${i.title}`}
                </Link>
                <span className="text-body-sm text-ink-2">{`${i.centreName} · ${i.submitted} submitted · ${i.marked} marked${i.onHold ? ` · ${i.onHold} on hold` : ""}${i.late ? ` · ${i.late} late` : ""}${i.markingDueOn ? ` · marking due ${formatDate(i.markingDueOn, false)}` : ""}`}</span>
              </div>
              <div className="flex items-center gap-3">
                {i.status === "DONE" ? <Badge tone="success">Done</Badge> : <Badge tone="warning">{`${i.toMark} to mark`}</Badge>}
                {i.toMark ? (
                  <ButtonLink href={`/staff/assessments/${i.assessmentId}/submissions?filter=NOT_MARKED&centreId=${i.centreId}`} size="sm">
                    Continue marking
                  </ButtonLink>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
