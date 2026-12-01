import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import { SUBMISSION_TONE, lagosLabel, marks } from "@/lib/b8";
import type { SubmissionPage, SubmissionRow } from "@/lib/types-b8";
import { AssessmentHeader, loadAssessment } from "@/components/assessments/headers";
import { ReleaseMarks } from "@/components/assessments/release";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Submissions" };

const FILTERS = ["ALL", "NOT_MARKED", "MARKED", "LATE", "FLAGGED", "RELEASED", "NOT_SUBMITTED"] as const;

function Tags({ s }: { s: SubmissionRow }) {
  return (
    <span className="flex flex-wrap gap-1">
      <Badge tone={s.onHold ? "warning" : SUBMISSION_TONE[s.status] ?? "neutral"}>{s.statusLabel}</Badge>
      {s.late ? <Badge tone="warning">Late</Badge> : null}
      {s.extensionTo ? <Badge tone="info">{`More time to ${lagosLabel(s.extensionTo)}`}</Badge> : null}
      {s.flagged ? <Badge tone="danger">{`${s.similarityPercent ?? ""}% similar`}</Badge> : null}
    </span>
  );
}

/** MK-01 submissions (filters: not marked, marked, late, flagged, released, not submitted; centre; live search), MK-01c release; MK-08a a centre's group. */
export default async function Submissions({ params, searchParams }: PageProps<"/staff/assessments/[id]/submissions">) {
  const { id } = await params;
  const sp = await searchParams;
  const r = await loadAssessment(id);
  if (!r.ok) return <LoadFailed result={r} what="this assignment" />;
  const a = r.data;
  const filter = (FILTERS as readonly string[]).includes(one(sp, "filter")) ? one(sp, "filter") : "ALL";
  const q = one(sp, "q");
  const centreId = one(sp, "centreId");
  const page = Number(one(sp, "page")) || 0;
  const list = await apiGet<SubmissionPage>(`/assessments/${id}/submissions${qs({ filter, q, centreId, page, size: 25 })}`).then(expectSession);
  const base = `/staff/assessments/${id}/submissions`;
  const lecturer = a.can.release;
  const groups = a.assignment?.groups ?? [];
  const centreName = groups.find((g) => g.centreId === centreId)?.centreName;
  const href = (f: string) => `${base}${qs({ filter: f === "ALL" ? null : f, centreId: centreId || null })}`;
  return (
    <>
      <AssessmentHeader a={a} tab="submissions" marker={a.can.mark && !lecturer} actions={lecturer ? <ReleaseMarks assessmentId={id} /> : undefined} />
      <p className="text-body text-ink-2">
        {`${centreName ? `${centreName} group · ` : ""}Due ${a.closesAtLabel ?? ""} · marking due ${a.assignment?.markingDueOn ?? "7 days after"} · marks reach students when the lecturer releases them.`}
        {centreName ? (
          <>
            {" "}
            <Link href={lecturer ? `/staff/assessments/${id}/groups` : base} className="font-semibold text-brand hover:underline">
              {lecturer ? "Back to all centres" : "All my students"}
            </Link>
          </>
        ) : null}
      </p>
      {!list.ok ? (
        <LoadFailed result={list} what="the submissions" />
      ) : (
        <>
          <ChipLinks
            label="Show"
            active={filter}
            chips={[
              { key: "ALL", label: `All ${list.data.counts.submitted + list.data.counts.notSubmitted}`, href: href("ALL") },
              { key: "NOT_MARKED", label: `Not marked ${list.data.counts.notMarked}`, href: href("NOT_MARKED") },
              { key: "MARKED", label: `Marked ${list.data.counts.marked}`, href: href("MARKED") },
              { key: "LATE", label: `Late ${list.data.counts.late}`, href: href("LATE") },
              { key: "FLAGGED", label: `Flagged ${list.data.counts.flagged}`, href: href("FLAGGED") },
              { key: "RELEASED", label: `Released ${list.data.counts.released}`, href: href("RELEASED") },
              { key: "NOT_SUBMITTED", label: `Not submitted ${list.data.counts.notSubmitted}`, href: href("NOT_SUBMITTED") },
            ]}
          />
          <LiveSearchForm action={base} label="Find a student" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            {filter !== "ALL" ? <input type="hidden" name="filter" value={filter} /> : null}
            <SearchBox placeholder="Name or matric number" label="Search students" defaultValue={q} />
            {groups.length > 1 && !(a.can.mark && !lecturer) ? (
              <FilterSelect label="Centre" name="centreId" defaultValue={centreId}>
                <option value="">All</option>
                {groups.map((g) => (
                  <option key={g.centreId} value={g.centreId}>
                    {g.centreName}
                  </option>
                ))}
              </FilterSelect>
            ) : null}
          </LiveSearchForm>
          {list.data.items.length ? (
            <>
              <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
                <table className="w-full border-collapse text-left">
                  <caption className="sr-only">Submissions</caption>
                  <thead className="bg-subtle text-label-sm text-ink-2">
                    <tr>
                      {["Student", "Centre", "Submitted", `Mark / ${marks(a.totalMarks)}`, "Similarity", "Status"].map((h) => (
                        <th key={h} scope="col" className="h-10 px-4 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.items.map((s) => (
                      <tr key={s.student.id} className="border-t border-line">
                        <th scope="row" className="px-4 py-2 font-normal">
                          {s.id ? (
                            <Link href={`/staff/assessments/submissions/${s.id}`} className="font-semibold text-ink hover:underline">
                              {s.student.fullName}
                            </Link>
                          ) : (
                            <span className="font-semibold text-ink">{s.student.fullName}</span>
                          )}
                          <span className="block font-mono text-body-sm text-ink-2">{s.student.matricNumber}</span>
                        </th>
                        <td className="px-4 text-body">{s.student.centreName ?? "–"}</td>
                        <td className="px-4 text-body">{s.submittedAtLabel ?? "–"}</td>
                        <td className="px-4 font-mono text-body tabular-nums">{s.finalMark != null ? (s.mark !== s.finalMark ? `${marks(s.mark)} → ${marks(s.finalMark)}` : marks(s.finalMark)) : "–"}</td>
                        <td className={`px-4 font-mono text-body tabular-nums ${s.flagged ? "font-semibold text-danger" : ""}`}>{s.similarityPercent != null ? `${s.similarityPercent}%` : s.id ? "Checking" : "–"}</td>
                        <td className="px-4">
                          <Tags s={s} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="flex flex-col gap-3 md:hidden" aria-label="Submissions">
                {list.data.items.map((s) => (
                  <li key={s.student.id} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
                    {s.id ? (
                      <Link href={`/staff/assessments/submissions/${s.id}`} className="text-label-lg text-ink hover:underline">
                        {s.student.fullName}
                      </Link>
                    ) : (
                      <span className="text-label-lg text-ink">{s.student.fullName}</span>
                    )}
                    <span className="text-body-sm text-ink-2">{`${s.student.matricNumber} · ${s.student.centreName ?? ""} · ${s.submittedAtLabel ?? ""}`}</span>
                    <Tags s={s} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <section className="rounded-lg border border-line bg-surface p-8 text-center">
              <p className="text-h4 text-ink">No submissions match</p>
              <p className="mt-1 text-body text-ink-2">Clear the search or choose another filter.</p>
            </section>
          )}
          <Pager page={page} size={list.data.size} total={list.data.total} href={(p) => `${base}${qs({ filter: filter === "ALL" ? null : filter, q, centreId, page: p || null })}`} noun="students" />
        </>
      )}
    </>
  );
}
