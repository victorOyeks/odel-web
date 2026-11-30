import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, pc, qs } from "@/lib/b7";
import type { ProgrammeList } from "@/lib/types-b7";
import { DashFailed, DashHeader, dashRole } from "@/components/b7/dash";
import { EmptyCard } from "@/components/staff/load-state";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Programmes" };

/** DR-08 / MG-04 programmes: students, fee paid, weekly active and pass rate. */
export default async function DashProgrammes({ searchParams }: PageProps<"/staff/dashboard/programmes">) {
  const sp = await searchParams;
  const dr = await dashRole();
  if (!dr.ok) return dr.page;
  const page = Number(one(sp, "page")) || 0;
  const res = await apiGet<ProgrammeList>(`/reporting/programmes${qs({ q: one(sp, "q"), sort: one(sp, "sort"), page, size: 25 })}`).then(expectSession);
  if (!res.ok) return <DashFailed result={res} what="the programmes" />;
  const d = res.data;
  const base = "/staff/dashboard/programmes";
  return (
    <>
      <DashHeader title="Programmes" subtitle={`${d.total} programmes`} computedAt={d.computedAt} canRefresh={dr.canRefresh} />
      <LiveSearchForm action={base} label="Find a programme" className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchBox placeholder="Programme" label="Search programmes" defaultValue={one(sp, "q")} />
        <FilterSelect label="Sort" name="sort" defaultValue={one(sp, "sort")}>
          <option value="">Most students</option>
          <option value="passRate">Lowest pass rate</option>
          <option value="weeklyActive">Lowest weekly active</option>
          <option value="name">Name</option>
        </FilterSelect>
      </LiveSearchForm>
      {d.items.length ? (
        <>
          <DataTable
            caption="Programmes"
            rows={d.items}
            rowKey={(r) => r.id}
            columns={[
              { header: "Programme", cell: (r) => <span className="font-semibold text-ink">{r.name}</span> },
              { header: "Faculty", cell: (r) => r.faculty?.name ?? "—" },
              { header: "Students", cell: (r) => r.students.toLocaleString("en-NG"), numeric: true },
              { header: "Fee paid", cell: (r) => pc(r.feePaidPercent), numeric: true },
              { header: "Weekly active", cell: (r) => pc(r.weeklyActivePercent), numeric: true },
              { header: "Pass rate (last sem.)", cell: (r) => pc(r.passRate), numeric: true },
            ]}
          />
          <Pager page={page} size={d.size} total={d.total} href={(p) => `${base}${qs({ q: one(sp, "q"), sort: one(sp, "sort"), page: p || null })}`} noun="programmes" />
        </>
      ) : (
        <EmptyCard title="No programmes match" icon="school">
          Clear the search.
        </EmptyCard>
      )}
    </>
  );
}
