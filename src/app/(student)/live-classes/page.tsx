import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { addDays, mondayOf, todayLagos } from "@/lib/b4";
import type { LiveSummary, RecordingRow, StudentWeek } from "@/lib/types-b4";
import { StudentFrame } from "@/components/student/home";
import { ClassRow, WeekGrid } from "@/components/live/student-bits";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { ChipLinks, TabLinks } from "@/components/ui/nav-bits";
import { PageState } from "@/components/ui/page-state";
import { ButtonLink } from "@/components/ui/button";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "Live classes" };

type Tab = "week" | "all" | "recordings";

/** C-01 this week, C-01b all classes (upcoming / past), C-05 recordings. */
export default async function StudentLiveClasses({ searchParams }: PageProps<"/live-classes">) {
  const s = await requireStudent();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const tab: Tab = str("tab") === "all" ? "all" : str("tab") === "recordings" ? "recordings" : "week";
  const today = todayLagos();
  const asked = /^\d{4}-\d{2}-\d{2}$/.test(str("from")) ? mondayOf(str("from")) : null;
  const past = str("when") === "past";
  const courseId = str("courseId");
  const frame = (c: React.ReactNode) => (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="classes" title="Live classes">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">Live classes</h1>
        <p className="text-body text-ink-2">Join from here 10 minutes before the start. Times are Lagos time.</p>
      </div>
      <TabLinks
        label="Live classes"
        active={tab}
        tabs={[
          { key: "week", label: "This week", href: "/live-classes" },
          { key: "all", label: "All classes", href: "/live-classes?tab=all" },
          { key: "recordings", label: "Recordings", href: "/live-classes?tab=recordings" },
        ]}
      />
      {c}
    </StudentFrame>
  );
  const failed = (r: { status: number; error: { error: string; message?: string } }) =>
    frame(
      <section className="rounded-lg border border-line bg-surface">
        {r.status === 403 ? (
          <PageState kind="empty" icon="how_to_reg" title="Register your courses first" action={<ButtonLink href="/registration">Go to registration</ButtonLink>}>
            {r.error.message ?? "Live classes show here for the courses you are registered for."}
          </PageState>
        ) : (
          <PageState kind="error" action={<RetryButton variant="secondary" />}>
            We could not load your live classes. Check your connection and try again.
          </PageState>
        )}
      </section>,
    );

  if (tab === "recordings") {
    const r = await apiGet<{ items: RecordingRow[] }>(`/live/me/recordings${courseId ? `?courseId=${encodeURIComponent(courseId)}` : ""}`);
    if (!r.ok) return failed(r);
    const all = r.data.items;
    const courses = [...new Map(all.map((x) => [x.course.id, x.course])).values()];
    return frame(
      <>
        {courses.length > 1 || courseId ? (
          <ChipLinks label="Course" active={courseId || "all"} chips={[{ key: "all", label: "All courses", href: "/live-classes?tab=recordings" }, ...courses.map((c) => ({ key: c.id, label: c.code, href: `/live-classes?tab=recordings&courseId=${c.id}` }))]} />
        ) : null}
        {all.length ? (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {all.map((x) => {
              const ready = x.status === "PUBLISHED" && x.itemId && x.offeringId;
              const body = (
                <>
                  <span aria-hidden="true" className={`flex size-12 shrink-0 items-center justify-center rounded-full ${ready ? "bg-brand text-white" : "bg-muted text-ink-3"}`}>
                    <Icon name={ready ? "play_arrow" : x.status === "PREPARING" ? "hourglass_top" : "play_disabled"} size={24} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-label-lg text-ink">{x.title}</span>
                    <span className="text-body-sm text-ink-2">{x.label}</span>
                    <span className="flex flex-wrap items-center gap-2 text-body-sm text-ink-2">
                      {ready ? (
                        <>
                          {x.weekNumber ? `Week ${x.weekNumber}` : null}
                          {x.sizeLabel ? ` · ${x.sizeLabel} at 360p` : null}
                        </>
                      ) : x.status === "PREPARING" ? (
                        <Badge tone="warning">Being prepared</Badge>
                      ) : (
                        <Badge>Not recorded</Badge>
                      )}
                    </span>
                  </span>
                </>
              );
              return (
                <li key={x.classId}>
                  {ready ? (
                    <Link href={`/courses/${x.offeringId}/items/${x.itemId}`} className="flex h-full items-center gap-3 rounded-lg border border-line bg-surface p-4 hover:shadow-pop">
                      {body}
                    </Link>
                  ) : (
                    <Link href={`/live-classes/${x.classId}`} className="flex h-full items-center gap-3 rounded-lg border border-line bg-surface p-4 opacity-80 hover:bg-subtle">
                      {body}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <section className="rounded-lg border border-line bg-surface">
            <PageState kind="empty" icon="movie" title="No recordings yet">
              Recordings of your live classes appear here, usually within a day of the class. They also go into the course week.
            </PageState>
          </section>
        )}
        <p className="text-body-sm text-ink-3">Recordings play in the course player: 360p uses about 2 MB a minute; audio only uses much less.</p>
      </>,
    );
  }

  if (tab === "all") {
    const range = past ? `from=${addDays(today, -120)}&to=${addDays(today, 0)}` : `from=${today}&to=${addDays(today, 120)}`;
    const r = await apiGet<StudentWeek>(`/live/me/classes?${range}${courseId ? `&courseId=${encodeURIComponent(courseId)}` : ""}`);
    if (!r.ok) return failed(r);
    const items = r.data.items.filter((c) => (past ? c.state === "ENDED" || (c.status === "CANCELLED" && c.date < today) : c.state !== "ENDED")).sort((a, b) => (past ? b.startsAt.localeCompare(a.startsAt) : a.startsAt.localeCompare(b.startsAt)));
    return frame(
      <>
        <ChipLinks
          label="Show"
          active={past ? "past" : "upcoming"}
          chips={[
            { key: "upcoming", label: "Upcoming", href: "/live-classes?tab=all" },
            { key: "past", label: "Past", href: "/live-classes?tab=all&when=past" },
          ]}
        />
        {items.length ? (
          <ul className="grid gap-3 xl:grid-cols-2">
            {items.map((c) => (
              <ClassRow key={c.id} c={c} />
            ))}
          </ul>
        ) : (
          <section className="rounded-lg border border-line bg-surface">
            <PageState kind="empty" icon="videocam" title={past ? "No past classes yet" : "No classes coming up"}>
              {past ? "Classes you could join appear here after they end, with your attendance and the recording." : "When a lecturer schedules a live class for one of your courses, it shows here and we tell you by push and email."}
            </PageState>
          </section>
        )}
      </>,
    );
  }

  // No dates: the API picks this week by its own clock (and labels it "This week").
  const r = await apiGet<StudentWeek>(asked ? `/live/me/classes?from=${asked}&to=${addDays(asked, 6)}` : "/live/me/classes");
  if (!r.ok) return failed(r);
  const w = r.data;
  const from = w.from;
  const thisWeek = !asked || asked === mondayOf(today);
  // An empty week points at the next class rather than leaving a blank page.
  const sum = w.items.length ? null : await apiGet<LiveSummary>("/live/me/summary");
  const next = sum?.ok ? (sum.data.liveNow ?? sum.data.next) : null;
  return frame(
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/live-classes?from=${addDays(from, -7)}`} aria-label="Previous week" className="flex size-12 items-center justify-center rounded-md text-icon hover:bg-subtle md:size-10">
          <Icon name="chevron_left" />
        </Link>
        <h2 className="text-h4 text-ink">{w.weekLabel}</h2>
        <Link href={`/live-classes?from=${addDays(from, 7)}`} aria-label="Next week" className="flex size-12 items-center justify-center rounded-md text-icon hover:bg-subtle md:size-10">
          <Icon name="chevron_right" />
        </Link>
        {!thisWeek ? (
          <Link href="/live-classes" className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
            Today
          </Link>
        ) : null}
        <span className="flex-1" />
        <Link href="/live-classes?tab=all" className="inline-flex min-h-12 items-center gap-1 text-label text-brand hover:underline md:min-h-0">
          See all classes <Icon name="chevron_right" size={16} />
        </Link>
      </div>
      {w.items.length ? (
        <WeekGrid from={from} items={w.items} />
      ) : next ? (
        <div className="flex flex-col gap-3">
          <p className="text-body text-ink-2">{thisWeek ? "No live classes this week. Your next one:" : "No live classes that week. Your next one:"}</p>
          <ul>
            <ClassRow c={next} />
          </ul>
        </div>
      ) : (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="empty" icon="videocam" title={thisWeek ? "No live classes this week" : "No live classes that week"} action={<ButtonLink href="/live-classes?tab=all" variant="secondary">See all classes</ButtonLink>}>
            When a lecturer schedules a class for one of your courses, it shows here and we tell you by push and email.
          </PageState>
        </section>
      )}
      <p className="text-body-sm text-ink-3">We remind you 1 day and 30 minutes before by push and email, and tell you at once if a class moves or is cancelled.</p>
    </>,
  );
}
