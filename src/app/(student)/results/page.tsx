import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MyResults, MySemester } from "@/lib/types-b6";
import { gp } from "@/lib/b6";
import { StudentFrame } from "@/components/student/home";
import { Icon } from "@/components/ui/icon";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";
import { HeldNotice, ResultNotices, SemesterResults, StudentResultsTabs } from "@/components/results/student";

export const metadata: Metadata = { title: "Results" };

/** G-01 hub (not out yet, with the timeline) · G-01b / G-01c held · G-02 the semester's results once published · E-33 / E-34 notices. */
export default async function MyResultsPage() {
  const s = await requireStudent();
  const r = await apiGet<MyResults>("/results/me");
  const d = r.ok ? r.data : null;
  const cur = d?.current;
  const sem = cur?.state === "PUBLISHED" && cur.semester ? await apiGet<MySemester>(`/results/me/semesters/${cur.semester.id}`) : null;
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="results" title="Results">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">Results</h1>
        <p className="text-body text-ink-2">{cur?.semester ? `${cur.semester.label} · ${s.profile.programme.name} · ${s.profile.levelLabel}` : "Your semester results, CGPA and progress"}</p>
      </div>
      <StudentResultsTabs active="semester" />
      {!d ? (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="error" action={<RetryButton variant="secondary" />}>
            We could not load your results. Check your connection and try again.
          </PageState>
        </section>
      ) : (
        <>
          <ResultNotices notices={d.notices} />
          {cur?.state === "HELD" && cur.held ? <HeldNotice held={cur.held} semester={cur.semester?.label} /> : null}
          {cur?.state === "PUBLISHED" && sem?.ok ? <SemesterResults d={sem.data} /> : null}
          {cur?.state === "NOT_YET" || !cur ? (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
              <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5">
                <div className="flex items-center gap-3">
                  <span className="flex size-12 items-center justify-center rounded-full bg-brand-subtle">
                    <Icon name="hourglass_top" size={24} className="text-brand" />
                  </span>
                  <h2 className="text-h3 text-ink">Your results are not out yet</h2>
                </div>
                <p className="text-body-lg text-ink-2">{cur?.stateLabel ?? "Your results are being approved. We will tell you by email, push and in the app when they are out."}</p>
                <ol className="flex flex-col gap-3">
                  {(cur?.timeline ?? []).map((t) => (
                    <li key={t.label} className="flex items-center gap-3">
                      <Icon name={t.done ? "check_circle" : "radio_button_unchecked"} size={24} className={t.done ? "text-success" : "text-icon-2"} />
                      <span className={`text-body-lg ${t.done ? "text-ink" : "text-ink-2"}`}>{t.label}</span>
                    </li>
                  ))}
                </ol>
                <p className="text-body-sm text-ink-2">Results usually come out about 10 weeks after exams, once the HOD, the faculty board, the ODeL director and Senate have approved them.</p>
              </section>
              <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-5">
                <h2 className="text-h4 text-ink">So far</h2>
                <p className="text-body text-ink-2">{d.latest ? `${d.latest.label}: GPA ${gp(d.latest.gpa)}` : "No earlier results yet."}</p>
                <p className="text-h2 text-ink">{`CGPA ${gp(d.cgpa)}`}</p>
                <p className="text-body text-ink-2">{d.standingLabel ?? "Good standing"}</p>
              </section>
            </div>
          ) : null}
        </>
      )}
    </StudentFrame>
  );
}
