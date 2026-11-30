import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one } from "@/lib/b7";
import type { CentreList, ProgrammeList, ReportType } from "@/lib/types-b7";
import type { NucPack } from "@/lib/types-b10";
import { dayTimeLabel, sizeLabel } from "@/lib/b10";
import { DownloadButton } from "@/components/b7/client-bits";
import { Card } from "@/components/staff/load-state";
import { DataTable } from "@/components/ui/data-table";
import { Pager } from "@/components/ui/nav-bits";
import { BuildNucPack } from "@/components/b10/nuc-pack";
import { DashFailed, DashHeader, dashRole } from "@/components/b7/dash";
import { Reports } from "@/components/b7/reports";

export const metadata: Metadata = { title: "Reports" };

/** DR-04 / MG-02 reports (RP-01, RP-02 … RP-02e): enrolment, attendance, fee status, results, engagement, assessment completion and more; RP-04 the NUC pack and RP-06 past packs. */
export default async function DashReports({ searchParams }: PageProps<"/staff/dashboard/reports">) {
  const sp = await searchParams;
  const dr = await dashRole();
  if (!dr.ok) return dr.page;
  const packPage = Number(one(sp, "packs")) || 0;
  const [types, centres, progs, packs] = await Promise.all([
    apiGet<{ items: ReportType[] }>("/reporting/reports").then(expectSession),
    apiGet<CentreList>("/reporting/centres?sort=name&size=100"),
    apiGet<ProgrammeList>("/reporting/programmes?sort=name&size=100"),
    apiGet<{ items: NucPack[]; page: number; size: number; total: number }>(`/reporting/nuc-packs?page=${packPage}&size=10`),
  ]);
  if (!types.ok) return <DashFailed result={types} what="the reports" />;
  return (
    <>
      <DashHeader title="Reports" subtitle="Preview a report, then download it as Excel or PDF" />
      <Reports types={types.data.items} initialType={one(sp, "type")} centres={centres.ok ? centres.data.items.map((c) => ({ id: c.id, name: c.name })) : []} programmes={progs.ok ? progs.data.items.map((p) => ({ id: p.id, name: p.name })) : []} />
      <Card title="NUC report pack">
        <p className="text-body text-ink-2">
          One download for the session: enrolment, engagement, attendance, assessment completion and results by centre and by programme, and course readiness, each as PDF and Excel, with a contents list.
        </p>
        <BuildNucPack />
        <h3 className="text-label-lg text-ink">Past packs</h3>
        {packs.ok && packs.data.items.length ? (
          <>
            <DataTable
              caption="Past NUC packs"
              rows={packs.data.items}
              rowKey={(p) => p.id}
              columns={[
                { header: "Pack", cell: (p) => <span className="font-mono">{p.fileName}</span> },
                { header: "Session", cell: (p) => `${p.sessionLabel}${p.semesterLabel ? ` · ${p.semesterLabel}` : ""}` },
                { header: "Files", cell: (p) => `${p.files} · ${sizeLabel(p.sizeBytes)}` },
                { header: "Built", cell: (p) => `${dayTimeLabel(p.builtAt)} · ${p.builtBy}` },
              ]}
              rowAction={(p) => <DownloadButton path={`/reporting/nuc-packs/${p.id}/download`} label="Download" variant="ghost" />}
            />
            <Pager page={packPage} size={packs.data.size} total={packs.data.total} href={(p) => `/staff/dashboard/reports?packs=${p}`} noun="packs" />
          </>
        ) : (
          <p className="text-body text-ink-2">{packs.ok ? "No packs built yet. The first one you build is kept here." : "We could not load the past packs. Refresh the page to try again."}</p>
        )}
      </Card>
    </>
  );
}
