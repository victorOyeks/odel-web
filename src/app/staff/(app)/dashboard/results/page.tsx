import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { pc } from "@/lib/b7";
import type { ResultsOverview } from "@/lib/types-b7";
import { BarList, StatCard, StatGrid } from "@/components/b7/bits";
import { DashFailed, DashHeader, dashRole } from "@/components/b7/dash";
import { Card } from "@/components/staff/load-state";

export const metadata: Metadata = { title: "Pass rates" };

/** MG-05 results: pass rate by faculty and programme, and where publication stands (read only). */
export default async function DashResults() {
  const dr = await dashRole();
  if (!dr.ok) return dr.page;
  const res = await apiGet<ResultsOverview>("/reporting/results").then(expectSession);
  if (!res.ok) return <DashFailed result={res} what="the results" />;
  const d = res.data;
  return (
    <>
      <DashHeader title="Pass rates" subtitle={d.semesterLabel} computedAt={d.computedAt} canRefresh={dr.canRefresh} />
      <StatGrid>
        <StatCard label="Pass rate" icon="task_alt" value={pc(d.passRate)} href="/staff/dashboard/programmes?sort=passRate" />
        <StatCard label="Published" icon="campaign" value={`${d.publication.published} of ${d.publication.total}`} sub="courses" href="/staff/results/sheets" />
        <StatCard label="In the approval chain" icon="hourglass_top" value={d.publication.inChain} href="/staff/results/sheets" />
        <StatCard label="Draft" icon="edit_note" value={d.publication.draft} href="/staff/results/sheets" />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="By faculty">
          <BarList caption="Pass rate by faculty" items={d.byFaculty.map((f) => ({ key: f.id, label: f.name, value: f.passRate ?? 0 }))} />
        </Card>
        <Card title="By programme">
          <BarList caption="Pass rate by programme" items={d.byProgramme.map((p) => ({ key: p.id, label: p.name, value: p.passRate ?? 0, href: "/staff/dashboard/programmes?sort=passRate" }))} />
        </Card>
      </div>
    </>
  );
}
