import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { formatDate, formatShort } from "@/lib/format";
import { plusDays } from "@/lib/b5";
import type { Inbox, SenateView, SheetList } from "@/lib/types-b6";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { NoteChanges, SenateDecision } from "@/components/results/approvals";
import { ResultsTabs } from "@/components/results/tabs";
import { Flash } from "@/components/results/flash";

export const metadata: Metadata = { title: "Senate" };

/** RS-17a what waits for Senate · RS-17 / RS-17b record the decision with the minute reference · RS-17c changes for Senate to note. */
export default async function SenatePage({ searchParams }: PageProps<"/staff/results/senate">) {
  const sp = await searchParams;
  const role = await activeRole();
  const [r, inbox, list] = await Promise.all([apiGet<SenateView>("/results/senate").then(expectSession), role === "REGISTRY" || role === "ODEL_ADMIN" ? apiGet<Inbox>("/results/approvals") : null, apiGet<SheetList>("/results/sheets")]);
  if (!r.ok) return <LoadFailed result={r} what="Senate's list" />;
  const d = r.data;
  const sheets = inbox?.ok ? inbox.data.groups.flatMap((g) => g.sheets) : [];
  const recorder = role === "REGISTRY" || role === "ODEL_ADMIN";
  const today = plusDays(0);
  return (
    <>
      <PageHeader title="Senate approvals" subtitle={`${list.ok ? list.data.semester?.label ?? "" : ""} · Senate's decision is recorded here with the minute reference. Approved sheets go to the ODeL director to publish; "not approved" returns them to their lecturers.`} />
      <ResultsTabs active="senate" />
      <Flash sp={sp} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Course sheets waiting", String(d.waiting.sheets), d.waiting.faculties.map((f) => `${f.name} ${f.sheets}`).join(" · ") || "none waiting"],
          ["Students", d.waiting.students.toLocaleString("en-NG"), "on the waiting sheets"],
          ["Decisions recorded", String(d.decisions.length), d.decisions[0] ? `last ${formatShort(d.decisions[0].at)}` : "none yet"],
          ["Changes to note", String(d.changesToNote.length), d.changesToNote.length ? "made after publishing" : "nothing to note"],
        ].map(([k, v, sub]) => (
          <div key={k} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{v}</span>
            <span className="text-body-sm text-ink-2">{sub}</span>
          </div>
        ))}
      </div>
      {d.waiting.sheets ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:items-start">
          <DataTable
            caption="Waiting for Senate"
            rows={sheets}
            rowKey={(s) => s.id}
            columns={[
              {
                header: "Course",
                cell: (s) => (
                  <Link href={`/staff/results/sheets/${s.id}`} className="font-semibold text-ink hover:underline">
                    <span className="font-mono">{s.course.code}</span> · {s.course.title}
                  </Link>
                ),
              },
              { header: "Lecturer", cell: (s) => s.lecturer ?? "—" },
              { header: "Students", cell: (s) => String(s.students), numeric: true },
              { header: "Pass rate", cell: (s) => (s.passRate != null ? `${s.passRate}%` : "—"), numeric: true },
            ]}
          />
          {recorder ? (
            <section aria-labelledby="dec-h" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
              <h2 id="dec-h" className="text-h4 text-ink">Record Senate&apos;s decision</h2>
              <SenateDecision semesterId={list.ok ? list.data.semester?.id ?? "" : ""} sheets={sheets.map((s) => ({ id: s.id, code: s.course.code, title: s.course.title, lecturer: s.lecturer }))} today={today} />
            </section>
          ) : null}
        </div>
      ) : (
        <EmptyCard title="Nothing waiting for Senate" icon="task_alt">
          Course sheets show here once the ODeL director has approved them. The Registry records Senate&apos;s decision with the minute reference.
        </EmptyCard>
      )}
      {d.changesToNote.length ? (
        <section aria-labelledby="note-h" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
          <h2 id="note-h" className="text-h4 text-ink">{`Changes for Senate to note (${d.changesToNote.length})`}</h2>
          <ul className="flex flex-col divide-y divide-line">
            {d.changesToNote.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2 text-body">
                <span className="font-mono text-ink">{c.course.code}</span>
                <span className="text-ink">{c.student.fullName}</span>
                <span className="font-mono text-ink-2">{`${c.old.total} ${c.old.grade} → ${c.new.total} ${c.new.grade}`}</span>
                <span className="text-ink-2">{`· ${c.director?.label ?? "signed off"}`}</span>
              </li>
            ))}
          </ul>
          {recorder ? <NoteChanges ids={d.changesToNote.map((c) => c.id)} /> : null}
        </section>
      ) : null}
      {d.decisions.length ? (
        <section aria-labelledby="hist-h" className="flex flex-col gap-3">
          <h2 id="hist-h" className="text-h4 text-ink">Decisions recorded</h2>
          <DataTable
            caption="Senate decisions"
            rows={d.decisions}
            rowKey={(x) => x.id}
            columns={[
              { header: "Minute", cell: (x) => <span className="font-mono font-semibold">{x.minuteRef}</span> },
              { header: "Decision", cell: (x) => <Badge tone={x.decision === "APPROVED" ? "success" : "danger"}>{x.decision === "APPROVED" ? "Approved" : "Not approved"}</Badge> },
              { header: "Meeting", cell: (x) => formatDate(x.meetingOn) },
              { header: "Sheets", cell: (x) => String(x.sheets), numeric: true },
              { header: "Recorded", cell: (x) => `${x.recordedBy} · ${formatShort(x.at)}` },
              { header: "What Senate asked", cell: (x) => x.comment ?? "—" },
            ]}
          />
        </section>
      ) : null}
    </>
  );
}
