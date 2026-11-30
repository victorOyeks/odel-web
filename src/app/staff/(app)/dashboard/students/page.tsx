import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { qs } from "@/lib/b7";
import type { ReportStudentList } from "@/lib/types-b7";
import { DashFailed, DashHeader, dashRole } from "@/components/b7/dash";
import { ReportStudents } from "@/components/b7/report-students";
import { DownloadButton } from "@/components/b7/client-bits";

export const metadata: Metadata = { title: "Students" };

const KEYS = ["centreId", "programmeId", "level", "fee", "registered", "active", "inactive", "q", "sort", "page"];

/** The list every "students" number opens on the dashboards (read only, with the filter on). */
export default async function DashStudents({ searchParams }: PageProps<"/staff/dashboard/students">) {
  const sp = await searchParams;
  const dr = await dashRole();
  if (!dr.ok) return dr.page;
  const params = Object.fromEntries(KEYS.map((k) => [k, typeof sp[k] === "string" ? (sp[k] as string) : ""]).filter(([, v]) => v));
  const res = await apiGet<ReportStudentList>(`/reporting/students${qs({ ...params, size: 25 })}`).then(expectSession);
  if (!res.ok) return <DashFailed result={res} what="the students" />;
  const { page: _p, ...filters } = params;
  void _p;
  return (
    <>
      <DashHeader title="Students" subtitle={res.data.showing} computedAt={res.data.computedAt} actions={<DownloadButton path={`/reporting/reports/STUDENTS/download${qs({ ...filters, format: "xlsx" })}`} label="Export" />} />
      <ReportStudents d={res.data} action="/staff/dashboard/students" params={params} keep={params.active ? { active: params.active } : {}} />
    </>
  );
}
