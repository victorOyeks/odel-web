import type { Metadata } from "next";
import { FreshProgress } from "@/components/learn/fresh";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MyCourses } from "@/lib/types-b3";
import { StudentFrame } from "@/components/student/home";
import { MiniProgress } from "@/components/learn/bits";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "My courses" };

/** L-03 My courses: the courses she registered for this semester, each with its progress. */
export default async function MyCoursesPage() {
  const s = await requireStudent();
  const r = await apiGet<MyCourses>("/content/me/courses");
  const frame = (c: React.ReactNode) => (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="courses" title="My courses">
      {c}
    </StudentFrame>
  );
  if (!r.ok)
    return frame(
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind="error" headingLevel={1} action={<RetryButton variant="secondary" />}>
          We could not load your courses. Check your connection and try again.
        </PageState>
      </section>,
    );
  const d = r.data;
  if (!d.registered)
    return frame(
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind="empty" headingLevel={1} icon="how_to_reg" title="Register your courses first" action={<ButtonLink href={d.registerPath ?? "/registration"}>Go to registration</ButtonLink>}>
          {d.message ?? "Your courses appear here after you register for this semester."}
        </PageState>
      </section>,
    );
  return frame(
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">My courses</h1>
        <p className="text-body text-ink-2">
          {d.semester?.label}
          {d.subtitle ? ` · ${d.subtitle}` : ""}
        </p>
      </div>
      <FreshProgress />
      {d.items.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {d.items.map((c) => (
            <li key={c.offeringId}>
              <Link href={`/courses/${c.offeringId}`} className="flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface hover:shadow-pop">
                <span className="flex items-center justify-between bg-brand px-4 py-2.5 text-label text-white">
                  <span className="font-mono">{c.course.code}</span>
                  {c.course.units ? <span className="text-body-sm opacity-90">{c.course.units} units</span> : null}
                </span>
                <span className="flex flex-1 flex-col gap-2 p-4">
                  <span className="text-h4 text-ink">{c.course.title}</span>
                  {c.lecturer ? (
                    <span className="flex items-center gap-1.5 text-body-sm text-ink-2">
                      <Icon name="person" size={16} className="text-icon-2" />
                      {c.lecturer.fullName}
                    </span>
                  ) : null}
                  <span className="flex-1" />
                  {c.empty ? (
                    <span className="rounded-md bg-subtle px-3 py-2 text-body-sm text-ink-2">Nothing added yet. We tell you when the first week is ready.</span>
                  ) : (
                    <>
                      <MiniProgress label={c.progress.label.replace(/ · \d+%$/, "")} percent={c.progress.percent} />
                      {c.currentWeek ? (
                        <span className="rounded-md bg-brand-subtle px-3 py-2 text-body-sm text-brand">
                          Now: Week {c.currentWeek.number} · {c.currentWeek.title}
                        </span>
                      ) : null}
                    </>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="empty" title="No courses yet">
            You are registered, but none of your courses has content this semester yet.
          </PageState>
        </section>
      )}
      <p className="text-body-sm text-ink-3">This page uses under 100 KB of data. Videos say their size before they play.</p>
    </>,
  );
}
