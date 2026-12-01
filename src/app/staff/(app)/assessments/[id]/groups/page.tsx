import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { formatDate } from "@/lib/format";
import { marks } from "@/lib/b8";
import type { GroupRow } from "@/lib/types-b8";
import { AssessmentHeader, loadAssessment } from "@/components/assessments/headers";
import { StatCard, StatGrid } from "@/components/b7/bits";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Marking by centre" };

/** MK-08 the lecturer's view of every centre group: facilitator, submitted, marked, average, on hold, late, due; a group opens MK-08a. */
export default async function MarkingByCentre({ params }: PageProps<"/staff/assessments/[id]/groups">) {
  const { id } = await params;
  const r = await loadAssessment(id);
  if (!r.ok) return <LoadFailed result={r} what="this assignment" />;
  const a = r.data;
  const list = await apiGet<{ items: GroupRow[] }>(`/assessments/${id}/groups`).then(expectSession);
  const actions = (
    <ButtonLink href={`/staff/assessments/${id}/submissions`} variant="secondary" leadingIcon="grading">
      All submissions
    </ButtonLink>
  );
  if (!list.ok) {
    return (
      <>
        <AssessmentHeader a={a} tab="groups" actions={actions} />
        <LoadFailed result={list} what="the centre groups" />
      </>
    );
  }
  const rows = list.data.items;
  const sum = (k: "students" | "submitted" | "marked" | "onHold" | "late") => rows.reduce((s, g) => s + g[k], 0);
  return (
    <>
      <AssessmentHeader a={a} tab="groups" actions={actions} />
      <StatGrid cols={4}>
        <StatCard label="Submitted" value={`${sum("submitted")} of ${sum("students")}`} icon="upload_file" href={`/staff/assessments/${id}/submissions`} />
        <StatCard label="Marked" value={sum("marked")} icon="task_alt" href={`/staff/assessments/${id}/submissions?filter=MARKED`} />
        <StatCard label="On hold" value={sum("onHold")} icon="warning" tone={sum("onHold") ? "warning" : "neutral"} href={`/staff/assessments/${id}/submissions?filter=FLAGGED`} />
        <StatCard label="Groups behind" value={rows.filter((g) => g.behind).length} icon="schedule" tone={rows.some((g) => g.behind) ? "danger" : "success"} />
      </StatGrid>
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <caption className="sr-only">Marking by centre</caption>
          <thead className="bg-subtle text-label-sm text-ink-2">
            <tr>
              {["Centre", "Facilitator", "Submitted", "Marked", "Average", "On hold", "Late", "Marking due", ""].map((h, i) => (
                <th key={i} scope="col" className="h-10 px-4 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.centreId} className="border-t border-line">
                <th scope="row" className="px-4 py-3 font-normal">
                  <Link href={`/staff/assessments/${id}/submissions?centreId=${g.centreId}`} className="font-semibold text-ink hover:underline">
                    {g.centreName}
                  </Link>
                </th>
                <td className={`px-4 text-body ${g.facilitator ? "text-ink" : "font-semibold text-warning-ink"}`}>{g.facilitator ?? "No facilitator"}</td>
                <td className="px-4 font-mono text-body tabular-nums">{`${g.submitted} of ${g.students}`}</td>
                <td className="px-4 font-mono text-body tabular-nums">{g.marked}</td>
                <td className="px-4 font-mono text-body tabular-nums">{marks(g.averageMark)}</td>
                <td className="px-4 font-mono text-body tabular-nums">{g.onHold}</td>
                <td className="px-4 font-mono text-body tabular-nums">{g.late}</td>
                <td className="px-4 text-body">{g.markingDueOn ? formatDate(g.markingDueOn, false) : "–"}</td>
                <td className="px-4">{g.behind ? <Badge tone="danger">Behind</Badge> : g.submitted && g.marked === g.submitted ? <Badge tone="success">Done</Badge> : <Badge tone="info">On track</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
