import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MySemester } from "@/lib/types-b6";
import { StudentFrame } from "@/components/student/home";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";
import { SemesterResults, StudentResultsTabs } from "@/components/results/student";

export const metadata: Metadata = { title: "Semester results" };

/** G-02 / G-02c one semester's results (from a notice or CGPA history). */
export default async function SemesterPage({ params }: PageProps<"/results/semesters/[semesterId]">) {
  const { semesterId } = await params;
  const s = await requireStudent();
  const r = await apiGet<MySemester>(`/results/me/semesters/${semesterId}`);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="results" title="Results">
      <div className="flex flex-col gap-1">
        <Link href="/results/history" className="inline-flex min-h-12 w-fit items-center font-semibold text-brand hover:underline md:min-h-0">
          ← CGPA history
        </Link>
        <h1 className="text-h2 text-ink">{r.ok ? `Results · ${r.data.semester.label}` : "Results"}</h1>
      </div>
      <StudentResultsTabs active="semester" />
      {r.ok ? (
        <SemesterResults d={r.data} />
      ) : (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind={r.status === 404 || r.status === 403 ? "empty" : "error"} title={r.status === 404 ? "Not out yet" : r.status === 403 ? "Your results are held" : undefined} action={r.status === 404 || r.status === 403 ? undefined : <RetryButton variant="secondary" />}>
            {r.status === 404 || r.status === 403 ? r.error.message : "We could not load these results. Check your connection and try again."}
          </PageState>
        </section>
      )}
    </StudentFrame>
  );
}
