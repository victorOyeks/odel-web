import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { nameOf } from "@/lib/b5";
import type { ConsoleSittingRow, ExamDay } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { ExamTabs } from "@/components/exams/tabs";
import { RefreshEvery } from "@/components/exams/refresh";

export const metadata: Metadata = { title: "Exam day" };

const STATUS: Record<string, [string, "success" | "warning" | "neutral" | "info" | "danger"]> = {
  NOT_STARTED: ["Not started", "neutral"],
  SCHEDULED: ["Not started", "neutral"],
  RUNNING: ["Running", "success"],
  PAUSED: ["Paused", "warning"],
  ENDED: ["Ended", "info"],
  NOT_SYNCED: ["Answers to come", "warning"],
};

/** XO-10 exam day at all centres (exam officer, admin, director); the coordinator's and invigilator's sittings today. */
export default async function ExamDayPage() {
  const role = await activeRole();
  const all = role === "EXAM_OFFICER" || role === "ODEL_ADMIN" || role === "ODEL_DIRECTOR" || role === "MANAGEMENT";
  if (all) {
    const r = await apiGet<ExamDay>("/cbt/exam-day").then(expectSession);
    if (!r.ok) return <LoadFailed result={r} what="exam day" />;
    const d = r.data;
    return (
      <>
        <PageHeader title="Exam day · all centres" subtitle="Live, updated every 30 seconds. Open a room to watch its console." />
        <ExamTabs active="day" />
        <RefreshEvery seconds={30} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ["Centres running", d.tiles.centresRunning, ""],
            ["Candidates writing", d.tiles.writing, "text-success-ink"],
            ["Seats offline", d.tiles.offline, d.tiles.offline ? "text-warning-ink" : ""],
            ["Incidents", d.tiles.incidents, d.tiles.incidents ? "text-danger" : ""],
          ].map(([k, v, tone]) => (
            <div key={k as string} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
              <span className="text-body-sm text-ink-2">{k}</span>
              <span className={`text-h2 ${tone || "text-ink"}`}>{v}</span>
            </div>
          ))}
        </div>
        {d.items.length ? (
          <DataTable
            caption="Rooms today"
            rows={d.items}
            rowKey={(i) => i.sittingId}
            columns={[
              {
                header: "Room",
                cell: (i) => (
                  <Link href={`/staff/exam-day/${i.sittingId}`} className="font-semibold text-ink hover:underline">
                    {nameOf(i.centre)} · {nameOf(i.room)}
                  </Link>
                ),
              },
              { header: "Signed in", cell: (i) => `${i.signedIn} / ${i.expected}` },
              { header: "Writing", cell: (i) => String(i.writing), numeric: true },
              { header: "Offline", cell: (i) => (i.offline ? <Badge tone="warning">{String(i.offline)}</Badge> : "0") },
              { header: "Submitted", cell: (i) => String(i.submitted), numeric: true },
              { header: "Last sync", cell: (i) => i.lastSyncLabel ?? "—" },
              { header: "Incidents", cell: (i) => (i.incidents ? String(i.incidents) : "—") },
              { header: "Status", cell: (i) => <Badge tone={(STATUS[i.status] ?? ["", "neutral"])[1]}>{(STATUS[i.status] ?? [i.status])[0]}</Badge> },
            ]}
            rowAction={(i) => (
              <Link href={`/staff/exam-day/${i.sittingId}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                Watch
              </Link>
            )}
          />
        ) : (
          <EmptyCard title="No exams today" icon="monitor_heart">
            Rooms appear here on the day of a sitting, with who is writing, offline and submitted.
          </EmptyCard>
        )}
      </>
    );
  }
  const r = await apiGet<{ items: ConsoleSittingRow[] }>("/cbt/console/sittings").then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="today's exams" />;
  return (
    <>
      <PageHeader title="Exam day" subtitle="Your centre's rooms today. Open a room's console to start it, watch every seat and handle incidents." />
      {r.data.items.length ? (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {r.data.items.map((s) => (
            <li key={s.id}>
              <Link href={`/staff/exam-day/${s.id}`} className="flex h-full flex-col gap-2 rounded-lg border border-line bg-surface p-4 hover:shadow-pop">
                <span className="flex items-center gap-2">
                  <span className="flex-1 text-label-lg text-ink">
                    {s.slot.course.code} · {nameOf(s.room)}
                  </span>
                  <Badge tone={(STATUS[s.status] ?? ["", "neutral"])[1]}>{(STATUS[s.status] ?? [s.status])[0]}</Badge>
                </span>
                <span className="text-body text-ink-2">{s.slot.label}</span>
                <span className="text-body-sm text-ink-2">
                  {nameOf(s.centre)} · {s.signedIn} of {s.expected} signed in
                </span>
                <span className="mt-auto text-label text-brand">Open the console →</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyCard title="No exams at your centre today" icon="monitor_heart">
          The console opens here on the day of a sitting. Seats are given on Exam seats beforehand.
        </EmptyCard>
      )}
    </>
  );
}
