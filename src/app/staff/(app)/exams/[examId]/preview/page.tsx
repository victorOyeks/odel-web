import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Exam, Preview } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Preview papers" };

/** XO-06 two sample papers side by side ("Draw another" takes the next sample). */
export default async function PreviewPage({ params, searchParams }: PageProps<"/staff/exams/[examId]/preview">) {
  const { examId } = await params;
  const sp = await searchParams;
  const a = Math.max(1, Number(sp.a) || 1);
  const b = Math.max(1, Number(sp.b) || a + 1);
  const [e, p1, p2] = await Promise.all([apiGet<Exam>(`/exam/exams/${examId}`).then(expectSession), apiGet<Preview>(`/exam/exams/${examId}/preview?sample=${a}`), apiGet<Preview>(`/exam/exams/${examId}/preview?sample=${b}`)]);
  if (!e.ok) return <LoadFailed result={e} what="the exam" />;
  if (!p1.ok) return <LoadFailed result={p1} what="the sample paper" />;
  const shared = p2.ok ? p1.data.questions.filter((q) => p2.data.questions.some((x) => x.questionId === q.questionId && q.section === "A")).length : 0;
  const objective = p1.data.questions.filter((q) => q.section === "A").length;
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href={`/staff/exams/${examId}`}>{`← ${e.data.course.code} exam`}</TextLink>
        <PageHeader title={`Preview · ${e.data.course.code}`} subtitle={`Two students' papers as they would be drawn · ${p1.data.durationMinutes} minutes · ${p1.data.totalMarks} marks. ${objective ? `${shared} of ${objective} objective questions are the same in both.` : ""}`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[
          { r: p1, which: "a", n: a },
          { r: p2, which: "b", n: b },
        ].map(({ r, which, n }) =>
          r.ok ? (
            <section key={which} className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-surface p-4">
              <div className="flex items-center gap-2">
                <h2 className="flex-1 text-h4 text-ink">{r.data.studentLabel}</h2>
                <Link href={`/staff/exams/${examId}/preview?a=${which === "a" ? Math.max(a, b) + 1 : a}&b=${which === "b" ? Math.max(a, b) + 1 : b}`} className="inline-flex min-h-12 items-center gap-1 text-label text-brand hover:underline md:min-h-0">
                  <Icon name="refresh" size={16} /> Draw another
                </Link>
              </div>
              <ol className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto pr-1">
                {r.data.questions.map((q) => (
                  <li key={q.questionId} className="flex flex-col gap-1 border-b border-line pb-3 last:border-0">
                    <p className="text-body text-ink">
                      <span className="font-mono text-ink-2">{q.number}.</span> {q.text}
                    </p>
                    <p className="text-body-sm text-ink-3">
                      {[q.topic, q.difficulty?.toLowerCase(), `${q.marks} mark${q.marks === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                    </p>
                    {q.options?.length ? (
                      <ul className="grid gap-1 sm:grid-cols-2">
                        {(q.options ?? []).map((o) => (
                          <li key={o.id} className={`rounded px-2 py-1 text-body-sm ${o.correct ? "bg-success-subtle text-success-ink" : "text-ink-2"}`}>
                            {o.label}. {o.text}
                            {o.bankLabel && o.bankLabel !== o.label ? <span className="text-ink-3"> ({o.bankLabel} in the bank)</span> : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ol>
            </section>
          ) : (
            <LoadFailed key={which} result={r} what={`sample ${n}`} />
          ),
        )}
      </div>
    </>
  );
}
