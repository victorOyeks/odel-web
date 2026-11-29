"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { PROGRESS_TONE } from "@/lib/b3";
import { cn } from "@/lib/cn";
import type { ProgressDetail, ProgressRow } from "@/lib/types-b3";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";
import { Panel } from "@/components/ui/panel";
import { SkeletonLine } from "@/components/ui/skeleton";

function Bar({ pct }: { pct: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 w-24 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className={cn("block h-1.5", pct >= 50 ? "bg-brand" : "bg-danger")} style={{ width: `${Math.max(2, pct)}%` }} />
      </span>
      <span className="font-mono text-body-sm tabular-nums">{pct}%</span>
    </span>
  );
}

/** T-07 class table; choosing a student opens T-07b (weeks, minutes per video, last active). */
export function ProgressTable({ offeringId, rows, caption }: { offeringId: string; rows: ProgressRow[]; caption: string }) {
  const [sel, setSel] = useState<ProgressRow | null>(null);
  return (
    <>
      <DataTable
        caption={caption}
        rows={rows}
        rowKey={(r) => r.studentId}
        columns={[
          {
            header: "Student",
            cell: (r) => (
              <button type="button" onClick={() => setSel(r)} className="flex flex-col text-left hover:underline">
                <span className="font-semibold text-ink">{r.fullName}</span>
                <span className="font-mono text-body-sm text-ink-2">{r.matricNumber}</span>
              </button>
            ),
          },
          { header: "Centre", cell: (r) => r.centre?.name ?? "—" },
          { header: "Progress", cell: (r) => <Bar pct={r.percent} /> },
          { header: "Videos watched", cell: (r) => r.videosLabel },
          { header: "Minutes", cell: (r) => r.minutesWatched.toLocaleString("en-NG"), numeric: true },
          { header: "Last active", cell: (r) => <span className={r.status === "INACTIVE" ? "text-danger" : undefined}>{r.lastActiveLabel ?? "Never"}</span> },
          { header: "Status", cell: (r) => <Badge tone={PROGRESS_TONE[r.status]}>{r.statusLabel}</Badge> },
        ]}
        rowAction={(r) => (
          <button type="button" onClick={() => setSel(r)} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
            Details<span className="sr-only"> for {r.fullName}</span>
          </button>
        )}
      />
      {sel ? <Detail offeringId={offeringId} row={sel} onClose={() => setSel(null)} /> : null}
    </>
  );
}

function Detail({ offeringId, row, onClose }: { offeringId: string; row: ProgressRow; onClose: () => void }) {
  const [d, setD] = useState<ProgressDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api<ProgressDetail>("GET", `/content/offerings/${offeringId}/progress/${row.studentId}`).then((r) => (r.ok ? setD(r.data) : setErr(r.error.message ?? "We could not load this student's progress.")));
  }, [offeringId, row.studentId]);
  return (
    <Panel open variant="sheet" onClose={onClose} title={row.fullName} description={`${row.matricNumber}${row.centre ? ` · ${row.centre.name}` : ""} · ${row.percent}% · last active ${row.lastActiveLabel ?? "never"}`}>
      {err ? <Banner tone="danger" title={err}>Close this panel and try again.</Banner> : null}
      {!d && !err ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">Loading</span>
          <SkeletonLine className="w-1/2" />
          <SkeletonLine className="h-24 w-full" />
        </div>
      ) : null}
      {d ? (
        <>
          <Badge tone={PROGRESS_TONE[d.status]}>{d.statusLabel}</Badge>
          <section className="flex flex-col gap-2">
            <h3 className="text-label-lg text-ink">Weeks</h3>
            <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
              {d.weeks.map((w) => (
                <li key={w.number} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="min-w-0 flex-1 text-body text-ink">
                    Week {w.number} · {w.title}
                  </span>
                  <span className="text-body-sm text-ink-2">
                    {w.itemsTotal ? `${w.itemsDone} of ${w.itemsTotal}` : "Nothing added"}
                  </span>
                  {w.done ? <Badge tone="success">Done</Badge> : null}
                </li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-label-lg text-ink">Videos</h3>
            {d.videos.length ? (
              <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
                {d.videos.map((v) => (
                  <li key={v.itemId} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="min-w-0 flex-1 text-body text-ink">{v.title}</span>
                    <span className="text-body-sm text-ink-2">
                      {v.watchedLabel ?? `${v.minutesWatched} min`} · {v.percentWatched}%
                    </span>
                    {v.done ? <Badge tone="success">Watched</Badge> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body text-ink-2">No videos are ready in this course yet.</p>
            )}
          </section>
        </>
      ) : null}
    </Panel>
  );
}
