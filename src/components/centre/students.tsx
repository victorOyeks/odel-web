"use client";

import { useState } from "react";
import Link from "next/link";
import { FEE_TONE, pc, qs } from "@/lib/b7";
import type { CentreStudentList, ListFilter } from "@/lib/types-b7";
import { DownloadButton, Toast } from "@/components/b7/client-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pager } from "@/components/ui/nav-bits";
import { MessageStudents } from "./message";

/**
 * CD-02 / CD-02c: the list with a tick column. Nothing ticked: "Message these 37" (the filter) and Export (the filtered list).
 * Ticked: "3 selected · Message 3 students · Export · Clear". The director and management only read.
 */
export function StudentTable({ d, centreId, centreQ, filter, filterLabel, canWrite, page, hrefBase, sort = "" }: { d: CentreStudentList; centreId: string; centreQ: string; filter: ListFilter; filterLabel: string; canWrite: boolean; page: number; hrefBase: string; sort?: string }) {
  const [ticked, setTicked] = useState<Map<string, string>>(new Map());
  const [toast, setToast] = useState<string | null>(null);
  const all = d.items.every((r) => ticked.has(r.studentId)) && d.items.length > 0;
  const toggle = (id: string, name: string) =>
    setTicked((t) => {
      const n = new Map(t);
      if (n.has(id)) n.delete(id);
      else n.set(id, name);
      return n;
    });
  const fq = qs(Object.fromEntries(Object.entries(filter).map(([k, v]) => [k, v == null ? null : String(v)])));
  const exportBase = `/centre/centres/${centreId}/students/export${fq}${fq ? "&" : "?"}`;
  const ids = [...ticked.keys()];
  const names = [...ticked.values()];
  const pageHref = (p: number) => {
    const u = new URLSearchParams(fq.slice(1));
    if (centreQ) u.set("centre", centreId);
    if (sort) u.set("sort", sort);
    if (p) u.set("page", String(p));
    return `${hrefBase}${u.size ? `?${u}` : ""}`;
  };
  return (
    <div className="flex flex-col gap-3">
      <Toast text={toast} onClose={() => setToast(null)} />
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 sm:flex-row sm:flex-wrap sm:items-center">
        {ids.length ? (
          <>
            <span className="text-label-lg text-ink" role="status">
              {ids.length} selected
            </span>
            {canWrite ? <MessageStudents centreId={centreId} to={{ studentIds: ids }} audience={ids.length === 1 ? names[0] : `${ids.length} students · ${filterLabel.toLowerCase()}`} label={`Message ${ids.length} student${ids.length === 1 ? "" : "s"}`} size="sm" /> : null}
            <DownloadButton path={`${exportBase}format=xlsx&ids=${ids.join(",")}`} label="Export" onDone={setToast} />
            <Button variant="ghost" size="sm" onClick={() => setTicked(new Map())}>
              Clear
            </Button>
          </>
        ) : (
          <>
            <span className="text-body text-ink-2">
              {d.total.toLocaleString("en-NG")} of {d.counts.all.toLocaleString("en-NG")} students · {filterLabel}
            </span>
            <span className="flex-1" />
            {canWrite && d.total ? <MessageStudents centreId={centreId} to={{ filter }} audience={`${d.total} students · ${filterLabel.toLowerCase()}`} label={`Message these ${d.total.toLocaleString("en-NG")}`} size="sm" variant="secondary" /> : null}
            <DownloadButton path={`${exportBase}format=xlsx`} label="Excel" onDone={setToast} />
            <DownloadButton path={`${exportBase}format=pdf`} label="PDF" icon="picture_as_pdf" onDone={setToast} />
          </>
        )}
      </div>
      {!d.activity.available ? <p className="text-body-sm text-warning-ink">Activity is being worked out. Try again soon.</p> : null}
      {d.items.length ? (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">Students at the centre</caption>
              <thead className="bg-subtle text-label-sm text-ink-2">
                <tr>
                  <th scope="col" className="h-10 w-12 px-4">
                    <input type="checkbox" className="size-5 accent-[var(--brand)]" aria-label="Tick every student on this page" checked={all} onChange={() => setTicked(all ? new Map() : new Map(d.items.map((r) => [r.studentId, r.fullName])))} />
                  </th>
                  {["Student", "Programme", "Level", "Registration", "Fee", "Last active", "Attendance"].map((h) => (
                    <th key={h} scope="col" className={`h-10 px-4 font-semibold ${h === "Attendance" ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.items.map((r) => (
                  <tr key={r.studentId} className={`border-t border-line ${ticked.has(r.studentId) ? "bg-brand-subtle" : ""}`}>
                    <td className="px-4">
                      <input type="checkbox" className="size-5 accent-[var(--brand)]" aria-label={`Tick ${r.fullName}`} checked={ticked.has(r.studentId)} onChange={() => toggle(r.studentId, r.fullName)} />
                    </td>
                    <th scope="row" className="px-4 py-2 font-normal">
                      <Link href={`/staff/centre/students/${r.studentId}${centreQ ? `?${centreQ}` : ""}`} className="font-semibold text-ink hover:underline">
                        {r.fullName}
                      </Link>
                      <span className="block font-mono text-body-sm text-ink-2">{r.matricNumber}</span>
                    </th>
                    <td className="px-4 text-body text-ink">{r.programme.name}</td>
                    <td className="px-4 text-body text-ink">{r.levelLabel}</td>
                    <td className="px-4 text-body text-ink">{r.registration.label}</td>
                    <td className="px-4">
                      <Badge tone={FEE_TONE[r.fee.status] ?? "neutral"}>{r.fee.label}</Badge>
                    </td>
                    <td className={`px-4 text-body ${r.activity.inactive ? "font-semibold text-warning-ink" : "text-ink"}`}>{d.activity.available ? r.activity.lastActiveLabel ?? "—" : "—"}</td>
                    <td className="px-4 text-right font-mono text-body text-ink tabular-nums">{d.activity.available ? pc(r.activity.attendancePercent) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-3 md:hidden" aria-label="Students at the centre">
            {d.items.map((r) => (
              <li key={r.studentId} className={`flex gap-3 rounded-lg border border-line p-4 ${ticked.has(r.studentId) ? "bg-brand-subtle" : "bg-surface"}`}>
                <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--brand)]" aria-label={`Tick ${r.fullName}`} checked={ticked.has(r.studentId)} onChange={() => toggle(r.studentId, r.fullName)} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Link href={`/staff/centre/students/${r.studentId}${centreQ ? `?${centreQ}` : ""}`} className="text-label-lg text-ink hover:underline">
                    {r.fullName}
                  </Link>
                  <span className="font-mono text-body-sm text-ink-2">{r.matricNumber}</span>
                  <span className="text-body text-ink-2">
                    {r.programme.name} · {r.levelLabel}
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-body">
                    <Badge tone={FEE_TONE[r.fee.status] ?? "neutral"}>{r.fee.label}</Badge>
                    <span className="text-ink-2">{r.registration.label}</span>
                  </span>
                  <span className={`text-body ${r.activity.inactive ? "text-warning-ink" : "text-ink-2"}`}>
                    Last active {r.activity.lastActiveLabel ?? "—"} · attendance {pc(r.activity.attendancePercent)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <section className="rounded-lg border border-line bg-surface p-8 text-center">
          <p className="text-h4 text-ink">{d.empty ?? "No students match. Clear the search or a filter."}</p>
          <Link href={pageHref(0).split("?")[0] + (centreQ ? `?${centreQ}` : "")} className="mt-2 inline-flex min-h-12 items-center font-semibold text-brand hover:underline">
            Clear the search and filters
          </Link>
        </section>
      )}
      <Pager page={page} size={d.size} total={d.total} href={pageHref} noun="students" />
    </div>
  );
}
