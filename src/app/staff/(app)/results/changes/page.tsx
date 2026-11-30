import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { formatShort } from "@/lib/format";
import type { Change } from "@/lib/types-b6";
import { CHANGE_TONE, gp } from "@/lib/b6";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { ChipLinks } from "@/components/ui/nav-bits";
import { ChangeDecision } from "@/components/results/changes";
import { ResultsTabs } from "@/components/results/tabs";
import { Flash } from "@/components/results/flash";

export const metadata: Metadata = { title: "Change requests" };

const FILTERS = [
  { key: "", label: "All" },
  { key: "WAITING_HOD", label: "With the HOD" },
  { key: "WAITING_DIRECTOR", label: "With the director" },
  { key: "APPLIED", label: "Applied" },
  { key: "DECLINED", label: "Declined" },
];

/** RS-07b my change requests (lecturer) · RS-11 / RS-11b / RS-11c the HOD's and the director's decisions. */
export default async function ChangesPage({ searchParams }: PageProps<"/staff/results/changes">) {
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const [r, role] = await Promise.all([apiGet<{ items: Change[] }>(`/results/changes${status ? `?status=${status}` : ""}`).then(expectSession), activeRole()]);
  if (!r.ok) return <LoadFailed result={r} what="the change requests" />;
  const items = r.data.items;
  return (
    <>
      <PageHeader
        title={role === "LECTURER" ? "My change requests" : "Score change requests"}
        subtitle={role === "LECTURER" ? "Ask for a change from a submitted sheet (Request a change on the student's row). The HOD approves, then the ODeL director signs off." : "A change after submission: the lecturer asks with a reason and evidence, the HOD approves, the ODeL director signs off; it applies at once and waits for Senate to note it."}
      />
      <ResultsTabs active="changes" />
      <Flash sp={sp} />
      <ChipLinks label="Filter by status" active={status} chips={FILTERS.map((f) => ({ key: f.key, label: f.label, href: `/staff/results/changes${f.key ? `?status=${f.key}` : ""}` }))} />
      {items.length ? (
        <ul className="flex flex-col gap-3">
          {items.map((c) => (
            <li key={c.id} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 flex-1 text-label-lg text-ink">
                  <Link href={`/staff/results/sheets/${c.sheetId}`} className="hover:underline">
                    <span className="font-mono">{c.course.code}</span>
                  </Link>
                  {` · ${c.student.fullName} · `}
                  <span className="font-mono text-ink-2">{c.student.matricNumber}</span>
                </h2>
                <Badge tone={CHANGE_TONE[c.status]}>{c.statusLabel}</Badge>
              </div>
              <dl className="grid gap-x-6 gap-y-2 text-body sm:grid-cols-2 xl:grid-cols-4">
                <div>
                  <dt className="text-body-sm text-ink-2">{c.part === "CA" ? "Coursework" : "Exam"}</dt>
                  <dd className="font-mono text-ink">{`${c.old.score ?? "—"} → ${c.new.score ?? "—"}`}</dd>
                </div>
                <div>
                  <dt className="text-body-sm text-ink-2">Total and grade</dt>
                  <dd className="font-mono text-ink">{`${c.old.total ?? "—"} ${c.old.grade ?? ""} → ${c.new.total ?? "—"} ${c.new.grade ?? ""}`}</dd>
                </div>
                <div>
                  <dt className="text-body-sm text-ink-2">Asked</dt>
                  <dd className="text-ink">{`${c.requestedBy} · ${formatShort(c.requestedAt)}`}</dd>
                </div>
                <div>
                  <dt className="text-body-sm text-ink-2">Effect</dt>
                  <dd className="text-ink">{c.effect ? `GPA ${gp(c.effect.gpaBefore)} → ${gp(c.effect.gpaAfter)} · CGPA ${gp(c.effect.cgpaBefore)} → ${gp(c.effect.cgpaAfter)}` : "Worked out when it is applied"}</dd>
                </div>
              </dl>
              <div className="flex flex-col gap-1 rounded-md bg-subtle p-3 text-body">
                <p className="text-ink">{c.reason}</p>
                <p className="text-ink-2">
                  {`Evidence: ${c.evidence}`}
                  {c.evidenceUrl ? (
                    <>
                      {" · "}
                      <a href={c.evidenceUrl} className="font-semibold text-brand hover:underline" target="_blank" rel="noreferrer">
                        Open the attached file
                      </a>
                    </>
                  ) : null}
                </p>
              </div>
              <ol className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-ink-2">
                <li>{`Asked · ${c.requestedBy} · ${formatShort(c.requestedAt)}`}</li>
                {c.hod ? <li>{c.hod.label ?? `HOD · ${c.hod.by}`}</li> : null}
                {c.director ? <li>{c.director.label ?? `Director · ${c.director.by}`}</li> : null}
                {c.senateNoted ? <li>{`Noted by Senate · minute ${c.senateNoted.minuteRef}`}</li> : null}
              </ol>
              {c.declined ? <p className="rounded-md bg-danger-subtle px-3 py-2 text-body text-ink">{`Declined by ${c.declined.by} (${c.declined.step === "HOD" ? "HOD" : "ODeL director"}): ${c.declined.reason}`}</p> : null}
              <ChangeDecision c={c} role={role ?? ""} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyCard title={status ? "No change requests with this status" : "No change requests yet"} icon="edit_note">
          {role === "LECTURER" ? "Open a submitted or published sheet and choose Request a change on the student's row." : "Requests from lecturers show here when they need your decision. We email you when one arrives."}
        </EmptyCard>
      )}
    </>
  );
}
