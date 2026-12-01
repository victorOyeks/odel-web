import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import { TYPE_LABEL, marks } from "@/lib/b8";
import type { AttemptPage, QuestionStat } from "@/lib/types-b8";
import { ExtraAttempt } from "@/components/assessments/extra-attempt";
import { AssessmentHeader, loadAssessment, loadCentres, loadCourse } from "@/components/assessments/headers";
import { StatCard, StatGrid } from "@/components/b7/bits";
import { ExportRows } from "@/components/staff/export-rows";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Quiz results" };

const STATUS_TONE = { SUBMITTED: "success", IN_PROGRESS: "info", NOT_ATTEMPTED: "neutral", TO_MARK: "warning" } as const;

/** AB-07 quiz results by student (attempts, best score, status; another attempt AB-07b) and AB-07a by question. */
export default async function QuizResults({ params, searchParams }: PageProps<"/staff/assessments/[id]/results">) {
  const { id } = await params;
  const sp = await searchParams;
  const r = await loadAssessment(id);
  if (!r.ok) return <LoadFailed result={r} what="this quiz" />;
  const a = r.data;
  const tab = one(sp, "tab") === "questions" ? "questions" : "students";
  const base = `/staff/assessments/${id}/results`;
  const lecturer = a.can.publish || a.can.edit || a.can.release;
  const toMarkLink = <ButtonLink href={`/staff/assessments/${id}/short-answers`} variant="secondary" leadingIcon="edit_note">Mark short answers</ButtonLink>;
  const tabs = (
    <ChipLinks
      label="Results by"
      active={tab}
      chips={[
        { key: "students", label: "By student", href: base },
        { key: "questions", label: "By question", href: `${base}?tab=questions` },
      ]}
    />
  );

  if (tab === "questions") {
    const stats = await apiGet<{ items: QuestionStat[] }>(`/assessments/${id}/questions/stats`).then(expectSession);
    return (
      <>
        <AssessmentHeader a={a} tab="results" actions={toMarkLink} />
        {tabs}
        {!stats.ok ? (
          <LoadFailed result={stats} what="the question results" />
        ) : (
          <ol className="flex flex-col gap-3">
            {stats.data.items.map((s) => (
              <li key={s.questionId} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:flex-row sm:items-center sm:gap-6">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-body-sm text-ink-2">{`Question ${s.position} · ${TYPE_LABEL[s.type]} · ${s.answered} answered`}</span>
                  <p className="text-body-lg text-ink">{s.text}</p>
                  {s.mostChosenWrong ? <p className="text-body-sm text-ink-2">{`Most chosen wrong answer: ${s.mostChosenWrong}`}</p> : null}
                </div>
                <div className="flex items-center gap-4">
                  {s.percentRight != null ? (
                    <span className={`font-mono text-h3 tabular-nums ${s.percentRight < 50 ? "text-danger" : "text-ink"}`}>{`${s.percentRight}%`}</span>
                  ) : (
                    <span className="text-body text-ink-2">Marked by hand</span>
                  )}
                  {lecturer && s.type !== "SHORT_ANSWER" ? (
                    <Link href={`/staff/assessments/${id}?question=${s.questionId}`} className="inline-flex min-h-12 items-center text-label text-brand hover:underline md:min-h-0">
                      Edit answer key
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )}
      </>
    );
  }

  const q = one(sp, "q");
  const centreId = one(sp, "centreId");
  const status = one(sp, "status");
  const page = Number(one(sp, "page")) || 0;
  const course = await loadCourse(a.course.id);
  const centres = course.ok ? await loadCentres(course.data) : [];
  const list = await apiGet<AttemptPage>(`/assessments/${id}/attempts${qs({ q, centreId, status, page, size: 25 })}`).then(expectSession);
  return (
    <>
      <AssessmentHeader a={a} tab="results" actions={toMarkLink} />
      {tabs}
      {!list.ok ? (
        <LoadFailed result={list} what="the quiz results" />
      ) : (
        <>
          <StatGrid cols={3}>
            <StatCard label="Attempted" value={list.data.summary.attempted} href={`${base}?status=SUBMITTED`} icon="task_alt" />
            <StatCard label="Not attempted" value={list.data.summary.notAttempted} href={`${base}?status=NOT_ATTEMPTED`} icon="person_off" tone={list.data.summary.notAttempted ? "warning" : "neutral"} />
            <StatCard label="Short answers to mark" value={list.data.summary.toMark} href={`/staff/assessments/${id}/short-answers`} icon="edit_note" tone={list.data.summary.toMark ? "warning" : "success"} />
          </StatGrid>
          <LiveSearchForm action={base} label="Find a student" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <SearchBox placeholder="Name or matric number" label="Search students" defaultValue={q} />
            {centres.length ? (
              <FilterSelect label="Centre" name="centreId" defaultValue={centreId}>
                <option value="">All</option>
                {centres.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </FilterSelect>
            ) : null}
            <FilterSelect label="Status" name="status" defaultValue={status}>
              <option value="">All</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="TO_MARK">Short answers to mark</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="NOT_ATTEMPTED">Not attempted</option>
            </FilterSelect>
            <ExportRows fileName={`${a.course.code.replace(" ", "")}-${a.title.split(" · ")[0].replace(" ", "")}-results.csv`} rows={[["Matric number", "Student", "Centre", "Attempts", "Best score", "Status"], ...list.data.items.map((x) => [x.student.matricNumber, x.student.fullName, x.student.centreName ?? "", `${x.attemptsUsed} of ${x.attemptLimit}`, x.bestScore ?? "", x.statusLabel])]} />
          </LiveSearchForm>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <caption className="sr-only">Results by student</caption>
              <thead className="bg-subtle text-label-sm text-ink-2">
                <tr>
                  {["Student", "Centre", "Attempts", `Best score / ${marks(a.totalMarks)}`, "Status", ""].map((h, i) => (
                    <th key={i} scope="col" className="h-10 px-4 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((x) => (
                  <tr key={x.student.id} className="border-t border-line">
                    <th scope="row" className="px-4 py-2 font-normal">
                      <span className="block font-semibold text-ink">{x.student.fullName}</span>
                      <span className="font-mono text-body-sm text-ink-2">{x.student.matricNumber}</span>
                    </th>
                    <td className="px-4 text-body text-ink">{x.student.centreName ?? "–"}</td>
                    <td className="px-4 text-body text-ink">{`${x.attemptsUsed} of ${x.attemptLimit}`}</td>
                    <td className="px-4 font-mono text-body text-ink tabular-nums">{marks(x.bestScore)}</td>
                    <td className="px-4">
                      <Badge tone={STATUS_TONE[x.status as keyof typeof STATUS_TONE] ?? "neutral"}>{x.statusLabel}</Badge>
                    </td>
                    <td className="px-2 text-right">{lecturer ? <ExtraAttempt assessmentId={id} student={x.student} /> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!list.data.items.length ? <p className="p-6 text-center text-body text-ink-2">No students match. Clear the search or a filter.</p> : null}
          </div>
          <Pager page={page} size={list.data.size} total={list.data.total} href={(p) => `${base}${qs({ q, centreId, status, page: p || null })}`} noun="students" />
        </>
      )}
    </>
  );
}
