import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { SheetList as SheetListT } from "@/lib/types-b6";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { SheetList } from "@/components/results/sheet-list";
import { ResultsTabs } from "@/components/results/tabs";

export const metadata: Metadata = { title: "Result sheets" };

/** Every result sheet in my scope this semester, with where each one is. */
export default async function SheetsPage({ searchParams }: PageProps<"/staff/results/sheets">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const [r, role] = await Promise.all([apiGet<SheetListT>("/results/sheets").then(expectSession), activeRole()]);
  if (!r.ok) return <LoadFailed result={r} what="the result sheets" />;
  const d = r.data;
  const counts = (st: string) => d.items.filter((s) => s.status === st).length;
  return (
    <>
      <PageHeader title="Result sheets" subtitle={`${d.semester?.label ?? "This semester"} · ${d.items.length} courses · ${counts("SUBMITTED")} in approval · ${counts("APPROVED")} approved · ${counts("PUBLISHED")} published`} />
      <ResultsTabs active="sheets" />
      {d.items.length ? (
        <SheetList items={d.items} action="/staff/results/sheets" q={one("q")} status={one("status")} page={Number(one("page")) || 0} lecturerView={role === "LECTURER"} />
      ) : (
        <EmptyCard title="No result sheets yet" icon="task_alt">
          {d.empty ?? "Sheets appear once students are registered for courses this semester."}
        </EmptyCard>
      )}
    </>
  );
}
