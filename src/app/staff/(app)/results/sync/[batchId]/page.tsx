import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { formatShort } from "@/lib/format";
import type { SyncBatchView } from "@/lib/types-b6";
import { SYNC_LABEL, SYNC_TONE } from "@/lib/b6";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { Icon } from "@/components/ui/icon";
import { ChipLinks, Pager, TextLink } from "@/components/ui/nav-bits";
import { RecordDetails, RetryBatch } from "@/components/results/sync";

export const metadata: Metadata = { title: "Sync batch" };
const SIZE = 25;

/** RS-16b one batch: every record with its status and reason, retry, the portal file (CSV). */
export default async function BatchPage({ params, searchParams }: PageProps<"/staff/results/sync/[batchId]">) {
  const { batchId } = await params;
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const page = Number(sp.page) || 0;
  const [r, role] = await Promise.all([apiGet<SyncBatchView>(`/results/sync/batches/${batchId}${status ? `?status=${status}` : ""}`).then(expectSession), activeRole()]);
  if (!r.ok) return <LoadFailed result={r} what="the sync batch" />;
  const { batch: b, records } = r.data;
  const shown = records.slice(page * SIZE, page * SIZE + SIZE);
  const canRetry = role !== "MANAGEMENT";
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href="/staff/results/sync">← Portal sync</TextLink>
        <PageHeader
          title={b.label}
          subtitle={`Sent ${formatShort(b.createdAt)} · ${b.records.toLocaleString("en-NG")} records · ${b.accepted.toLocaleString("en-NG")} accepted · ${b.rejected} rejected${b.pending ? ` · ${b.pending} waiting` : ""}`}
          actions={
            <a href={`/api/v1/results/sync/batches/${b.id}/portal.csv`} className="inline-flex h-12 items-center gap-2 rounded-md border-[1.5px] border-brand px-4 text-label text-brand hover:bg-brand-subtle md:h-10">
              <Icon name="download" /> Download portal file (CSV)
            </a>
          }
        />
      </div>
      {canRetry ? (
        <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:flex-row sm:items-center">
          <p className="flex-1 text-body text-ink-2">{b.rejected ? "Fix what each rejected record needs (the reason says how), then sync again. A retry reads the student's current matric number." : "Every record is on the portal."}</p>
          <RetryBatch batchId={b.id} />
        </div>
      ) : null}
      <ChipLinks
        label="Filter by status"
        active={status}
        chips={[
          { key: "", label: `All (${b.records})` },
          { key: "REJECTED", label: `Rejected (${b.rejected})` },
          { key: "ACCEPTED", label: `Accepted (${b.accepted})` },
        ].map((c) => ({ ...c, href: `/staff/results/sync/${b.id}${c.key ? `?status=${c.key}` : ""}` }))}
      />
      <DataTable
        caption="Records"
        rows={shown}
        rowKey={(x) => x.id}
        columns={[
          { header: "Student", cell: (x) => <span><span className="font-semibold">{x.student.fullName}</span> <span className="font-mono text-ink-2">{x.student.matricNumber}</span></span> },
          { header: "Course", cell: (x) => <span className="font-mono">{x.courseCode ?? "—"}</span> },
          { header: "Status", cell: (x) => <Badge tone={SYNC_TONE[x.status]}>{SYNC_LABEL[x.status] ?? x.status}</Badge> },
          { header: "Reason", cell: (x) => x.reason ?? "—" },
          { header: "Attempts", cell: (x) => String(x.attempts), numeric: true },
        ]}
        rowAction={(x) => <RecordDetails rec={x} />}
      />
      <Pager page={page} size={SIZE} total={records.length} href={(p) => `/staff/results/sync/${b.id}?${new URLSearchParams({ ...(status ? { status } : {}), ...(p ? { page: String(p) } : {}) })}`} noun="records" />
    </>
  );
}
