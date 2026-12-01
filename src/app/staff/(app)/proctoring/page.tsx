import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import { REVIEW_TONE, timeLabel } from "@/lib/b10";
import type { ProctorExamRow, Queue } from "@/lib/types-b10";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { StatCard, StatGrid } from "@/components/b7/bits";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Online exam review" };

const FILTERS = [
  ["TO_REVIEW", "To review"],
  ["FLAGGED", "Flagged"],
  ["REVIEWED", "Reviewed"],
  ["REFERRED", "Panel cases"],
  ["ALL", "All sittings"],
] as const;

/** PR-01 the review queue with an exam picker (most flags first), PR-04 panel cases (the Referred chip). */
export default async function ProctoringQueue({ searchParams }: PageProps<"/staff/proctoring">) {
  const sp = await searchParams;
  const exams = await apiGet<{ semester?: { label: string }; items: ProctorExamRow[] }>("/exam/proctoring/exams").then(expectSession);
  const header = <PageHeader title="Online exam review" subtitle="Flagged online sittings: look at the photos and the timeline, then clear or refer each one." />;
  if (!exams.ok)
    return (
      <>
        {header}
        <LoadFailed result={exams} what="the online exams" />
      </>
    );
  const list = exams.data.items;
  if (!list.length)
    return (
      <>
        {header}
        <EmptyCard title="No online exams this semester" icon="videocam">
          An exam sat from home shows here once its rules say online, proctored (Exams → the exam → Online exam rules) and it is published.
        </EmptyCard>
      </>
    );
  const examId = list.some((e) => e.examId === one(sp, "exam")) ? one(sp, "exam") : list[0].examId;
  const filter = FILTERS.some(([k]) => k === one(sp, "filter")) ? one(sp, "filter") : "TO_REVIEW";
  const q = one(sp, "q");
  const page = Number(one(sp, "page")) || 0;
  const r = await apiGet<Queue>(`/exam/proctoring/exams/${examId}/sittings${qs({ filter, q, page, size: 25 })}`);
  const e = list.find((x) => x.examId === examId)!;
  const href = (f: string, p = 0) => `/staff/proctoring${qs({ exam: examId, filter: f === "TO_REVIEW" ? null : f, q, page: p || null })}`;
  return (
    <>
      <PageHeader
        title="Online exam review"
        subtitle={`${exams.data.semester?.label ?? ""} · ${e.reviewedLabel}`}
        actions={
          <ButtonLink href={`/staff/exams/${examId}/online`} variant="secondary" leadingIcon="tune">
            Online exam rules
          </ButtonLink>
        }
      />
      <LiveSearchForm action="/staff/proctoring" label="Choose the exam and search" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <FilterSelect label="Exam" name="exam" defaultValue={examId}>
          {list.map((x) => (
            <option key={x.examId} value={x.examId}>{`${x.course.code} · ${x.windowLabel}`}</option>
          ))}
        </FilterSelect>
        {filter !== "TO_REVIEW" ? <input type="hidden" name="filter" value={filter} /> : null}
        <SearchBox placeholder="Name or matric number" label="Search sittings" defaultValue={q} />
      </LiveSearchForm>
      <StatGrid cols={4}>
        <StatCard label="Sittings" value={e.sittings.toLocaleString("en-NG")} sub={`${e.submitted} submitted`} icon="videocam" />
        <StatCard label="To review" value={e.toReview} sub="flagged, waiting for you" icon="flag" tone={e.toReview ? "warning" : "neutral"} href={href("TO_REVIEW")} />
        <StatCard label="Cleared" value={e.cleared} sub="released for marking" icon="check_circle" href={href("REVIEWED")} />
        <StatCard label="Panel cases" value={e.referred} sub="referred, score held" icon="shield_person" href={href("REFERRED")} />
      </StatGrid>
      <ChipLinks label="Which sittings" active={filter} chips={FILTERS.map(([k, label]) => ({ key: k, label: k === "TO_REVIEW" ? `${label} ${e.toReview}` : k === "REFERRED" ? `${label} ${e.referred}` : label, href: href(k) }))} />
      {!r.ok ? (
        <LoadFailed result={r} what="the sittings" />
      ) : r.data.items.length ? (
        <>
          <DataTable
            caption={`${e.course.code} online sittings`}
            rows={r.data.items}
            rowKey={(x) => x.sittingId}
            columns={[
              {
                header: "Student",
                cell: (x) => (
                  <span className="flex flex-col">
                    <Link href={`/staff/proctoring/${x.sittingId}`} className="font-semibold text-ink hover:underline">
                      {x.student.fullName}
                    </Link>
                    <span className="font-mono text-body-sm text-ink-2">{x.student.matricNumber}</span>
                  </span>
                ),
              },
              { header: "Centre", cell: (x) => x.student.centre ?? "–" },
              { header: "Sat", cell: (x) => `${timeLabel(x.startedAt)} – ${timeLabel(x.submittedAt)}${x.submitReason === "TIME_UP" ? " (time up)" : x.submitReason === "WARNINGS" ? " (warnings)" : ""}` },
              { header: "Flags", cell: (x) => (x.flags.length ? <span className="flex flex-col gap-0.5">{x.flags.map((f) => <span key={f.code} className="text-body-sm text-danger">{f.label}</span>)}</span> : <span className="text-ink-2">None</span>) },
              { header: "Photos", cell: (x) => x.snapshots, numeric: true },
              { header: "Review", cell: (x) => <Badge tone={REVIEW_TONE[x.review] ?? "neutral"}>{x.reviewLabel}</Badge> },
            ]}
            rowAction={(x) => (
              <Link href={`/staff/proctoring/${x.sittingId}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                {x.review === "PENDING" ? "Review" : "Open"}<span className="sr-only"> {x.student.fullName}</span>
              </Link>
            )}
          />
          <p className="text-body-sm text-ink-2">{`${r.data.showingLabel}${filter === "TO_REVIEW" ? " flagged sittings, most serious first." : "."}`}</p>
          {r.data.total > r.data.size ? <Pager page={page} size={r.data.size} total={r.data.total} href={(p) => href(filter, p)} noun="sittings" /> : null}
        </>
      ) : (
        <EmptyCard title={filter === "TO_REVIEW" ? "Nothing to review" : "No sittings here"} icon="task_alt">
          {filter === "TO_REVIEW" ? "Every flagged sitting of this exam has a decision. New flags appear as students submit." : q ? "No sitting matches that name or matric number." : "Choose another chip to see other sittings."}
        </EmptyCard>
      )}
    </>
  );
}
