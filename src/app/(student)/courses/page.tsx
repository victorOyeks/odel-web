import type { Metadata } from "next";
import { FreshProgress } from "@/components/learn/fresh";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MyCourses } from "@/lib/types-b3";
import type { RegMe, Registration } from "@/lib/types-b2";
import { SemesterPicker } from "@/components/semester/semester-picker";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { StudentFrame } from "@/components/student/home";
import { MiniProgress } from "@/components/learn/bits";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "My courses" };

/**
 * L-03 My courses: the courses she registered for this semester, each with its progress. B11: a semester picker; an earlier
 * (closed) semester's courses open as a read-only archive.
 */
export default async function MyCoursesPage({ searchParams }: PageProps<"/courses">) {
  const sp = await searchParams;
  const asked = typeof sp.semesterId === "string" ? sp.semesterId : "";
  const s = await requireStudent();
  const [r, me, regs] = await Promise.all([
    apiGet<MyCourses>(`/content/me/courses${asked ? `?semesterId=${encodeURIComponent(asked)}` : ""}`),
    apiGet<RegMe>("/registration/me"),
    apiGet<{ items: Registration[] }>("/registration/me/registrations"),
  ]);
  // the current semester, then every earlier one she registered for (newest first)
  const current = me.ok ? me.data.semester : null;
  const options: { id: string; label: string }[] = current ? [{ id: current.id, label: current.label }] : [];
  for (const reg of regs.ok ? regs.data.items : []) if (!options.some((o) => o.id === reg.semester.id)) options.push({ id: reg.semester.id, label: `${reg.semester.label} · archived` });
  const shownId = r.ok ? (r.data.semester?.id ?? asked) : asked;
  const archived = !!asked && !!current && asked !== current.id;
  const picker = options.length > 1 && shownId ? <SemesterPicker value={shownId} options={options} /> : null;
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
      <>
      {picker ? <div className="flex justify-end">{picker}</div> : null}
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind="empty" headingLevel={1} icon="how_to_reg" title="Register your courses first" action={<ButtonLink href={d.registerPath ?? "/registration"}>Go to registration</ButtonLink>}>
          {d.message ?? "Your courses appear here after you register for this semester."}
          {options.length > 1 ? " Your earlier semesters' courses are still here: pick one above." : ""}
        </PageState>
      </section>
      </>,
    );
  return frame(
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="flex flex-wrap items-center gap-2 text-h2 text-ink">
            My courses {archived ? <Badge tone="info">Archived</Badge> : null}
          </h1>
          <p className="text-body text-ink-2">
            {d.semester?.label}
            {d.subtitle ? ` · ${d.subtitle}` : ""}
          </p>
        </div>
        {picker}
      </div>
      {archived ? (
        <Banner tone="info" icon="lock" title={`${d.semester?.label ?? "This semester"} is closed`}>
          Its courses are kept as a read-only archive: read and watch them as before. Nothing in them changes any more.
        </Banner>
      ) : null}
      <FreshProgress />
      {d.items.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {d.items.map((c) => (
            <li key={c.offeringId}>
              <Link href={`/courses/${c.offeringId}`} className="flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface hover:shadow-pop">
                <span className={`flex items-center justify-between px-4 py-2.5 text-label text-white ${archived ? "bg-ink-2" : "bg-brand"}`}>
                  <span className="font-mono">{c.course.code}</span>
                  {archived ? <span className="text-body-sm">Archived</span> : c.course.units ? <span className="text-body-sm opacity-90">{c.course.units} units</span> : null}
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
                      {c.currentWeek && !archived ? (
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
