import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { ReportType } from "@/lib/types-b7";
import { CentreHeader, CentreLoadFailed, CentreTabs, centreContext } from "@/components/centre/context";
import { Reports } from "@/components/b7/reports";

export const metadata: Metadata = { title: "Centre reports" };

/** CD-09 centre reports: students list, attendance, fee status (paid or not) and engagement, for my centre; Excel or PDF. */
export default async function CentreReports({ searchParams }: PageProps<"/staff/centre/reports">) {
  const sp = await searchParams;
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const res = await apiGet<{ items: ReportType[] }>("/reporting/reports").then(expectSession);
  if (!res.ok) return <CentreLoadFailed result={res} what="the reports" />;
  const allowed = ["STUDENTS", "ATTENDANCE", "FEES", "ENGAGEMENT"];
  return (
    <>
      <CentreHeader c={c} path="/staff/centre/reports" title="Centre reports" subtitle={`${c.centre.name} · preview a report, then download it as Excel or PDF`} />
      <CentreTabs c={c} active="reports" />
      <Reports types={res.data.items.filter((t) => allowed.includes(t.type))} centres={[]} programmes={[]} fixedCentreId={c.centre.id} />
    </>
  );
}
