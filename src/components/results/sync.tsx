"use client";

// RS-16b retry every rejected record (or "nothing to send") · RS-16c / RS-16d one record: what was sent, each attempt, the fix, retry.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import { formatShort } from "@/lib/format";
import type { SyncBatchView, SyncRecord, SyncRecordDetail } from "@/lib/types-b6";
import { SYNC_LABEL, SYNC_TONE } from "@/lib/b6";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";

export function RetryBatch({ batchId }: { batchId: string }) {
  const router = useRouter();
  const act = useAction();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="flex flex-col gap-2">
      <Button
        leadingIcon="refresh"
        loading={act.busy === "r"}
        onClick={async () => {
          const r = await act.run<SyncBatchView>("r", "POST", `/results/sync/batches/${batchId}/retry`);
          if (r.ok) {
            setMsg(r.data.message ?? "Sent again");
            router.refresh();
          }
        }}
      >
        Sync again
      </Button>
      {msg ? <Banner tone="success" title={msg} /> : null}
      {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not send. Try again."} /> : null}
    </span>
  );
}

export function RecordDetails({ rec }: { rec: SyncRecord }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<SyncRecordDetail | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const r = d?.record ?? rec;
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        onClick={async () => {
          setOpen(true);
          setLoadErr(null);
          const x = await api<SyncRecordDetail>("GET", `/results/sync/records/${rec.id}`);
          if (x.ok) setD(x.data);
          else setLoadErr(x.error.message ?? "We could not load this record. Try again.");
        }}
      >
        Details
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        variant="sheet"
        title={`${r.student.fullName} · ${r.courseCode ?? ""}`}
        description={<span className="font-mono">{r.student.matricNumber}</span>}
        footer={
          r.status === "REJECTED" ? (
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Close
              </Button>
              <Button
                leadingIcon="refresh"
                loading={act.busy === "x"}
                onClick={async () => {
                  const y = await act.run<SyncRecord>("x", "POST", `/results/sync/records/${rec.id}/retry`);
                  if (y.ok) {
                    setD((old) => ({ record: y.data, payload: old?.payload }));
                    router.refresh();
                  }
                }}
              >
                Retry this record
              </Button>
            </>
          ) : undefined
        }
      >
        {loadErr ? <Banner tone="danger" title={loadErr} /> : null}
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={SYNC_TONE[r.status]}>{SYNC_LABEL[r.status] ?? r.status}</Badge>
          <span className="text-body text-ink-2">{`${r.attempts} attempt${r.attempts === 1 ? "" : "s"}${r.lastAttemptAt ? ` · last ${formatShort(r.lastAttemptAt)}` : ""}`}</span>
        </div>
        {r.status === "REJECTED" ? (
          <Banner tone="danger" title={r.reason ?? "The portal refused this record."}>
            {r.fix ?? "Fix the record, then retry."}
          </Banner>
        ) : null}
        {r.status === "ACCEPTED" && act.busy === null && d && rec.status === "REJECTED" ? <Banner tone="success" title="Accepted by the portal" /> : null}
        {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not send. Try again."} /> : null}
        {d?.payload ? (
          <section className="flex flex-col gap-1">
            <h3 className="text-label text-ink">What was sent</h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md bg-subtle p-3 text-body">
              {Object.entries(d.payload as Record<string, unknown>).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-ink-2">{k.replace(/([A-Z])/g, " $1").toLowerCase()}</dt>
                  <dd className="font-mono text-ink">{v == null ? "—" : String(v)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
        {r.log?.length ? (
          <section className="flex flex-col gap-1">
            <h3 className="text-label text-ink">Attempts</h3>
            <ol className="flex flex-col gap-1 text-body">
              {r.log.map((l, i) => (
                <li key={i} className="flex flex-wrap gap-2">
                  <span className="text-ink-2">{formatShort(l.at)}</span>
                  <Badge tone={SYNC_TONE[l.status] ?? "neutral"}>{SYNC_LABEL[l.status] ?? l.status}</Badge>
                  {l.reason ? <span className="text-ink-2">{l.reason}</span> : null}
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </Panel>
    </>
  );
}
