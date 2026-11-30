import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { STATUS_TONE, one, pc, qs } from "@/lib/b7";
import type { CentreList } from "@/lib/types-b7";
import { DownloadButton } from "@/components/b7/client-bits";
import { DashFailed, DashHeader, dashRole } from "@/components/b7/dash";
import { EmptyCard } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Centres" };

/** DR-06 all centres, DR-06b by pass rate, MG-03 (read only): sort, Needs attention, live search, 25 a page. */
export default async function DashCentres({ searchParams }: PageProps<"/staff/dashboard/centres">) {
  const sp = await searchParams;
  const dr = await dashRole();
  if (!dr.ok) return dr.page;
  const sort = one(sp, "sort") || "students";
  const status = one(sp, "status");
  const page = Number(one(sp, "page")) || 0;
  const res = await apiGet<CentreList>(`/reporting/centres${qs({ sort, status, q: one(sp, "q"), dir: one(sp, "dir"), page, size: 25 })}`).then(expectSession);
  if (!res.ok) return <DashFailed result={res} what="the centres" />;
  const d = res.data;
  const base = "/staff/dashboard/centres";
  const href = (x: Record<string, string | number | null>) => `${base}${qs({ sort: sort === "students" ? null : sort, status: status || null, q: one(sp, "q") || null, ...x })}`;
  return (
    <>
      <DashHeader title="Centres" subtitle={`${d.counts.all} study centres`} computedAt={d.computedAt} canRefresh={dr.canRefresh} actions={<DownloadButton path="/reporting/reports/CENTRES/download?format=xlsx" label="Export" />} />
      <ChipLinks label="Which centres" active={status || "all"} chips={[{ key: "all", label: `All ${d.counts.all}`, href: href({ status: null, page: null }) }, { key: "NEEDS_ATTENTION", label: `Needs attention ${d.counts.needsAttention}`, href: href({ status: "NEEDS_ATTENTION", page: null }) }]} />
      <LiveSearchForm action={base} label="Find a centre" className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <SearchBox placeholder="Centre or coordinator" label="Search centres" defaultValue={one(sp, "q")} />
        <FilterSelect label="Sort" name="sort" defaultValue={sort}>
          <option value="students">Most students</option>
          <option value="weeklyActive">Lowest weekly active</option>
          <option value="passRate">Lowest pass rate</option>
          <option value="feePaid">Fee paid</option>
          <option value="name">Name</option>
          <option value="computers">Computers</option>
        </FilterSelect>
      </LiveSearchForm>
      {d.items.length ? (
        <>
          <DataTable
            caption="Study centres"
            rows={d.items}
            rowKey={(r) => r.id}
            columns={[
              { header: "Centre", cell: (r) => <Link href={`/staff/dashboard/centres/${r.id}`} className="font-semibold text-ink hover:underline">{r.name}</Link> },
              { header: "Coordinator", cell: (r) => (r.coordinator ? r.coordinatorLabel : <span className="text-warning-ink">{r.coordinatorLabel}</span>) },
              { header: "Students", cell: (r) => r.students.toLocaleString("en-NG"), numeric: true },
              { header: "Fee paid", cell: (r) => pc(r.feePaidPercent), numeric: true },
              { header: "Weekly active", cell: (r) => pc(r.weeklyActivePercent), numeric: true },
              { header: "Inactive", cell: (r) => r.inactive, numeric: true },
              { header: "Computers", cell: (r) => r.computers, numeric: true },
              { header: "Pass rate (last sem.)", cell: (r) => pc(r.passRate), numeric: true },
              { header: "Status", cell: (r) => <Badge tone={STATUS_TONE[r.status] ?? "neutral"}>{r.statusLabel}</Badge> },
            ]}
          />
          <Pager page={page} size={d.size} total={d.total} href={(p) => href({ page: p || null })} noun="centres" />
        </>
      ) : (
        <EmptyCard title="No centres match" icon="location_on">
          Clear the search, or choose All.
        </EmptyCard>
      )}
    </>
  );
}
