import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { one } from "@/lib/b7";
import { MY_STATUS_TONE } from "@/lib/b8";
import type { MyList } from "@/lib/types-b8";
import { StudentFrame } from "@/components/student/home";
import { RetryButton } from "@/components/states/retry-button";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { ChipLinks, TextLink } from "@/components/ui/nav-bits";
import { PageState } from "@/components/ui/page-state";

export const metadata: Metadata = { title: "Assessments" };

/** AS-01 quizzes and assignments by due date (All / To do / Done); AS-00 nothing yet. */
export default async function MyAssessments({ searchParams }: PageProps<"/assessments">) {
  const s = await requireStudent();
  const sp = await searchParams;
  const filter = one(sp, "filter") === "TODO" ? "TODO" : one(sp, "filter") === "DONE" ? "DONE" : "ALL";
  const r = await apiGet<MyList>(`/assessments/me?filter=${filter}`);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="assessments" title="Assessments">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1">
          <h1 className="text-h2 text-ink">Assessments</h1>
          <p className="text-body text-ink-2">Quizzes and assignments for your courses this semester</p>
        </div>
        <TextLink href="/assessments/coursework">My coursework marks</TextLink>
      </div>
      {!r.ok ? (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="error" action={<RetryButton variant="secondary" />}>
            We could not load your assessments. Check your connection and try again.
          </PageState>
        </section>
      ) : (
        <>
          <ChipLinks
            label="Show"
            active={filter}
            chips={[
              { key: "ALL", label: `All ${r.data.counts.all}`, href: "/assessments" },
              { key: "TODO", label: `To do ${r.data.counts.todo}`, href: "/assessments?filter=TODO" },
              { key: "DONE", label: `Done ${r.data.counts.done}`, href: "/assessments?filter=DONE" },
            ]}
          />
          {r.data.items.length ? (
            <ul className="flex flex-col gap-3">
              {r.data.items.map((a) => (
                <li key={a.id}>
                  <Link href={`/assessments/${a.id}`} className="flex items-center gap-4 rounded-lg border border-line bg-surface p-4 hover:border-brand">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-brand">
                      <Icon name={a.kind === "QUIZ" ? "quiz" : "assignment"} size={24} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="text-body-sm text-ink-2">{`${a.course.code} · ${a.kind === "QUIZ" ? "Quiz" : "Assignment"}`}</span>
                      <span className="text-label-lg text-ink">{a.title}</span>
                      <span className="text-body-sm text-ink-2">{a.closesAtLabel ? `${a.kind === "QUIZ" ? "Closes" : "Due"} ${a.closesAtLabel}` : ""}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <Badge tone={MY_STATUS_TONE[a.myStatus] ?? "neutral"}>{a.myStatusLabel}</Badge>
                      {a.score ? <span className="font-mono text-label text-ink">{a.score}</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <section className="rounded-lg border border-line bg-surface">
              <PageState kind="empty" title={filter === "TODO" ? "Nothing to do right now" : "No assessments yet"}>
                {filter === "TODO" ? "You are up to date. New quizzes and assignments appear here and we email you when they open." : "Your lecturers have not set any quizzes or assignments yet. We email you when one opens."}
              </PageState>
            </section>
          )}
        </>
      )}
    </StudentFrame>
  );
}
