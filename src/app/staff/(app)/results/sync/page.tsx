import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { formatShort } from "@/lib/format";
import type { SyncList } from "@/lib/types-b6";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { ResultsTabs } from "@/components/results/tabs";

export const metadata: Metadata = { title: "Portal sync" };

const KIND: Record<string, string> = { PUBLICATION: "Publication", CHANGE: "Score change", RELEASE: "Released hold" };

/** RS-16 every batch sent to the university portal: accepted, rejected, waiting; open one for the per-record log. */
export default async function SyncPage() {
  const r = await apiGet<SyncList>("/results/sync").then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the portal sync" />;
  const d = r.data;
  const tot = d.items.reduce((a, b) => ({ records: a.records + b.records, accepted: a.accepted + b.accepted, rejected: a.rejected + b.rejected }), { records: 0, accepted: 0, rejected: 0 });
  return (
    <>
      <PageHeader title="University portal sync" subtitle={`Results go to the university portal for each publication, change and released hold.${d.note ? ` ${d.note}` : ""}`} />
      <ResultsTabs active="sync" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Records sent", tot.records.toLocaleString("en-NG"), `${d.items.length} batch${d.items.length === 1 ? "" : "es"}`],
          ["Accepted", tot.accepted.toLocaleString("en-NG"), "on the portal"],
          ["Rejected", tot.rejected.toLocaleString("en-NG"), tot.rejected ? "open the batch to see why and retry" : "none"],
          ["Held back", String(d.withheld), "sent when released"],
        ].map(([k, v, sub]) => (
          <div key={k} className={`flex flex-col gap-1 rounded-lg border bg-surface p-4 ${k === "Rejected" && tot.rejected ? "border-danger-line" : "border-line"}`}>
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{v}</span>
            <span className="text-body-sm text-ink-2">{sub}</span>
          </div>
        ))}
      </div>
      {d.items.length ? (
        <DataTable
          caption="Sync batches"
          rows={d.items}
          rowKey={(b) => b.id}
          columns={[
            {
              header: "Batch",
              cell: (b) => (
                <Link href={`/staff/results/sync/${b.id}`} className="font-semibold text-ink hover:underline">
                  {b.label}
                </Link>
              ),
            },
            { header: "Kind", cell: (b) => KIND[b.kind] ?? b.kind },
            { header: "Sent", cell: (b) => formatShort(b.createdAt) },
            { header: "Records", cell: (b) => b.records.toLocaleString("en-NG"), numeric: true },
            { header: "Result", cell: (b) => (b.rejected ? <Badge tone="danger">{`${b.rejected} rejected · ${b.accepted.toLocaleString("en-NG")} accepted`}</Badge> : b.pending ? <Badge tone="neutral">{`${b.pending} waiting`}</Badge> : <Badge tone="success">{(b.sentByFile ? `Sent by file · ${b.sentByFile}` : `All ${b.accepted.toLocaleString("en-NG")} accepted`)}</Badge>) },
            { header: "Mode", cell: (b) => (b.mode === "csv" ? "CSV file" : b.mode === "fake" ? "Test portal" : "Portal API") },
          ]}
          rowAction={(b) => (
            <Link href={`/staff/results/sync/${b.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
              {b.rejected ? "See why" : "Open"}
            </Link>
          )}
        />
      ) : (
        <EmptyCard title="Nothing sent yet" icon="sync">
          A batch goes to the portal when results are published, and again for each change or released hold.
        </EmptyCard>
      )}
    </>
  );
}
