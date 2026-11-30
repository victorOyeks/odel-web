import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { FEE_TONE, one, qs } from "@/lib/b7";
import type { CentrePayments } from "@/lib/types-b7";
import { CentreHeader, CentreLoadFailed, CentreTabs, centreContext } from "@/components/centre/context";
import { StatCard, StatGrid } from "@/components/b7/bits";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Payments at the centre" };

/** Payments at my centre (backlog D2 B26), read-only: paid or not and what the student paid. The fee split is never shown. */
export default async function CentrePaymentsPage({ searchParams }: PageProps<"/staff/centre/payments">) {
  const sp = await searchParams;
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const page = Number(one(sp, "page")) || 0;
  const res = await apiGet<CentrePayments>(`/centre/centres/${c.centre.id}/payments${qs({ q: one(sp, "q"), status: one(sp, "status"), page })}`).then(expectSession);
  if (!res.ok) return <CentreLoadFailed result={res} what="the payments" />;
  const d = res.data;
  const base = "/staff/centre/payments";
  const href = (status: string) => `${base}${qs({ centre: c.q ? c.centre.id : null, status })}`;
  return (
    <>
      <CentreHeader c={c} path={base} title="Payments at the centre" subtitle={`${d.semester?.label ?? "This semester"} · read only`} />
      <CentreTabs c={c} active="payments" />
      <StatGrid cols={3}>
        <StatCard label="Paid" icon="payments" value={d.counts.paid.toLocaleString("en-NG")} href={href("PAID")} />
        <StatCard label="Not paid" icon="warning" value={d.counts.notPaid.toLocaleString("en-NG")} href={href("NOT_PAID")} tone={d.counts.notPaid ? "warning" : "neutral"} />
        <StatCard label="Confirming" icon="hourglass_top" value={d.counts.confirming.toLocaleString("en-NG")} href={href("CONFIRMING")} />
      </StatGrid>
      <LiveSearchForm action={base} label="Find a payment" className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {c.q ? <input type="hidden" name="centre" value={c.centre.id} /> : null}
        <SearchBox placeholder="Name or matric number" label="Search payments" defaultValue={one(sp, "q")} />
        <FilterSelect label="Status" name="status" defaultValue={one(sp, "status")}>
          <option value="">All</option>
          <option value="PAID">Paid</option>
          <option value="NOT_PAID">Not paid</option>
          <option value="CONFIRMING">Confirming</option>
        </FilterSelect>
      </LiveSearchForm>
      <DataTable
        caption="Payments"
        rows={d.items}
        rowKey={(r) => r.studentId}
        columns={[
          { header: "Student", cell: (r) => <span className="flex flex-col"><span className="font-semibold text-ink">{r.fullName}</span><span className="font-mono text-body-sm text-ink-2">{r.matricNumber}</span></span> },
          { header: "Status", cell: (r) => <Badge tone={FEE_TONE[r.status] ?? "neutral"}>{r.label}</Badge> },
          { header: "Paid on", cell: (r) => r.paidLabel ?? "—" },
          { header: "Reference", cell: (r) => (r.reference ? <span className="font-mono">{r.reference}</span> : "—") },
          { header: "Amount paid", cell: (r) => (r.amount != null ? `₦${r.amount.toLocaleString("en-NG")}` : "—"), numeric: true },
        ]}
      />
      <Pager page={page} size={d.size} total={d.total} href={(p) => `${base}${qs({ centre: c.q ? c.centre.id : null, q: one(sp, "q"), status: one(sp, "status"), page: p || null })}`} noun="students" />
    </>
  );
}
