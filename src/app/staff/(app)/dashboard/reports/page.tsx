import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one } from "@/lib/b7";
import type { CentreList, ProgrammeList, ReportType } from "@/lib/types-b7";
import { DashFailed, DashHeader, dashRole } from "@/components/b7/dash";
import { Reports } from "@/components/b7/reports";

export const metadata: Metadata = { title: "Reports" };

/** DR-04 / MG-02 reports: enrolment, attendance, fee status (paid or not), results, engagement, students, centres, course readiness. */
export default async function DashReports({ searchParams }: PageProps<"/staff/dashboard/reports">) {
  const sp = await searchParams;
  const dr = await dashRole();
  if (!dr.ok) return dr.page;
  const [types, centres, progs] = await Promise.all([
    apiGet<{ items: ReportType[] }>("/reporting/reports").then(expectSession),
    apiGet<CentreList>("/reporting/centres?sort=name&size=100"),
    apiGet<ProgrammeList>("/reporting/programmes?sort=name&size=100"),
  ]);
  if (!types.ok) return <DashFailed result={types} what="the reports" />;
  return (
    <>
      <DashHeader title="Reports" subtitle="Preview a report, then download it as Excel or PDF" />
      <Reports types={types.data.items} initialType={one(sp, "type")} centres={centres.ok ? centres.data.items.map((c) => ({ id: c.id, name: c.name })) : []} programmes={progs.ok ? progs.data.items.map((p) => ({ id: p.id, name: p.name })) : []} />
    </>
  );
}
