import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import { marks } from "@/lib/b8";
import type { Gradebook } from "@/lib/types-b8";
import { CourseHeader, loadCentres, loadCourse } from "@/components/assessments/headers";
import { SendGradebook } from "@/components/assessments/send-gradebook";
import { DownloadButton } from "@/components/b7/client-bits";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager, TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Gradebook" };

const TAG_TONE: Record<string, "warning" | "danger" | "info" | "neutral"> = { "Not submitted": "danger", "Not attempted": "danger", Late: "warning", "More time": "info", "Not marked yet": "neutral", "On hold": "warning" };

/** MK-06 gradebook (search, centre filter, 25 a page, cell tags, Excel), MK-07 send to the score sheet, MK-06d after sending. */
export default async function GradebookPage({ params, searchParams }: PageProps<"/staff/assessments/courses/[courseId]/gradebook">) {
  const { courseId } = await params;
  const sp = await searchParams;
  const r = await loadCourse(courseId);
  if (!r.ok) return <LoadFailed result={r} what="this course" />;
  const c = r.data;
  const q = one(sp, "q");
  const centreId = one(sp, "centreId");
  const page = Number(one(sp, "page")) || 0;
  const [g, centres] = await Promise.all([apiGet<Gradebook>(`/assessments/courses/${courseId}/gradebook${qs({ q, centreId, page, size: 25 })}`).then(expectSession), loadCentres(c)]);
  const base = `/staff/assessments/courses/${courseId}/gradebook`;
  const lecturer = c.myRole === "LECTURER";
  const kindOf = new Map(c.items.map((a) => [a.id, a.kind]));
  return (
    <>
      <CourseHeader
        c={c}
        tab="gradebook"
        title="Gradebook"
        actions={
          <>
            <DownloadButton path={`/assessments/courses/${courseId}/gradebook.xlsx`} label="Excel" size="md" />
            {lecturer && g.ok ? <SendGradebook courseId={courseId} courseCode={c.course.code} total={g.data.total} changes={g.data.changesSinceSending} sentBefore={!!g.data.sent} /> : null}
          </>
        }
      />
      {!g.ok ? (
        <LoadFailed result={g} what="the gradebook" />
      ) : (
        <>
          {g.data.sent ? (
            <Banner tone={g.data.changesSinceSending ? "warning" : "success"} title={`Sent to the score sheet ${g.data.sent.atLabel} · ${g.data.sent.count} students`}>
              {g.data.changesSinceSending ? `${g.data.changesSinceSending} change${g.data.changesSinceSending === 1 ? "" : "s"} since sending: send again so the score sheet has ${g.data.changesSinceSending === 1 ? "it" : "them"}.` : "The score sheet shows this coursework as “From assessments”."}
            </Banner>
          ) : null}
          {!g.data.weightsOk ? (
            <Banner tone="warning" title="The weights do not add up yet" action={<TextLink href={`/staff/assessments/courses/${courseId}/weights`}>Fix the weighting</TextLink>}>
              The gradebook cannot be sent until they add up to {g.data.caTotal}.
            </Banner>
          ) : null}
          <LiveSearchForm action={base} label="Find a student" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <SearchBox placeholder="Name or matric number" label="Search students" defaultValue={q} />
            {centres.length ? (
              <FilterSelect label="Centre" name="centreId" defaultValue={centreId}>
                <option value="">All</option>
                {centres.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </FilterSelect>
            ) : null}
          </LiveSearchForm>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <caption className="sr-only">Gradebook</caption>
              <thead className="bg-subtle text-label-sm text-ink-2">
                <tr>
                  <th scope="col" className="h-12 px-4 font-semibold">Student</th>
                  {g.data.columns.map((col) => (
                    <th key={col.assessmentId} scope="col" className="px-3 font-semibold">
                      <span className="block">{col.title}</span>
                      <span className="font-normal">{`of ${marks(col.totalMarks)} · counts ${marks(col.weight)}`}</span>
                    </th>
                  ))}
                  <th scope="col" className="px-4 text-right font-semibold">{`CA / ${g.data.caTotal}`}</th>
                </tr>
              </thead>
              <tbody>
                {g.data.items.map((row) => (
                  <tr key={row.student.id} className="border-t border-line align-top">
                    <th scope="row" className="px-4 py-2 font-normal">
                      <span className="block font-semibold text-ink">{row.student.fullName}</span>
                      <span className="block font-mono text-body-sm text-ink-2">{row.student.matricNumber}</span>
                      <span className="text-body-sm text-ink-2">{row.student.centreName}</span>
                    </th>
                    {row.cells.map((cell) => {
                      const href = kindOf.get(cell.assessmentId) === "QUIZ" ? `/staff/assessments/${cell.assessmentId}/results?q=${encodeURIComponent(row.student.matricNumber)}` : `/staff/assessments/${cell.assessmentId}/submissions?q=${encodeURIComponent(row.student.matricNumber)}`;
                      return (
                        <td key={cell.assessmentId} className="px-3 py-2">
                          <Link href={href} className="block font-mono text-body text-ink tabular-nums hover:underline" title="Open to check or change this mark">
                            {cell.mark != null ? `${marks(cell.mark)} → ${marks(cell.counts)}` : marks(cell.counts)}
                          </Link>
                          {cell.tag ? <Badge tone={TAG_TONE[cell.tag] ?? "neutral"} className="mt-1">{cell.tag}</Badge> : null}
                        </td>
                      );
                    })}
                    <td className="px-4 py-2 text-right">
                      <span className="block font-mono text-label-lg text-ink tabular-nums">{marks(row.ca)}</span>
                      {row.changedSinceSending ? <Badge tone="warning">{`Changed since sending (was ${marks(row.sentCa)})`}</Badge> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!g.data.items.length ? <p className="p-6 text-center text-body text-ink-2">No students match. Clear the search or the centre.</p> : null}
          </div>
          <p className="text-body-sm text-ink-2">Each cell is the mark → what it counts towards CA. Missing work counts 0 once the assessment has closed; unmarked work counts 0 until it is marked. Open a cell to check or change the mark: a change after release needs a reason and the student is told.</p>
          <Pager page={page} size={g.data.size} total={g.data.total} href={(p) => `${base}${qs({ q, centreId, page: p || null })}`} noun="students" />
        </>
      )}
    </>
  );
}
