import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { clock } from "@/lib/b3";
import type { Announcement, MyOffering } from "@/lib/types-b3";
import type { Forum } from "@/lib/types-b9";
import { ForumThreads } from "@/components/support/forum-threads";
import { StudentFrame } from "@/components/student/home";
import { FreshProgress } from "@/components/learn/fresh";
import { Crumbs, MiniProgress, learnErrorText } from "@/components/learn/bits";
import { AnnouncementCard } from "@/components/learn/announcement";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TabLinks } from "@/components/ui/nav-bits";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "Course" };

/** L-04 course page: progress, weeks (closed weeks say when they open), announcements, about. E-11 when empty. */
export default async function CoursePage({ params, searchParams }: PageProps<"/courses/[offeringId]">) {
  const { offeringId } = await params;
  const sp = await searchParams;
  const tab = sp.tab === "announcements" || sp.tab === "about" || sp.tab === "forum" ? sp.tab : "weeks";
  const s = await requireStudent();
  const [r, anns] = await Promise.all([
    apiGet<MyOffering>(`/content/me/offerings/${offeringId}`),
    tab === "announcements" ? apiGet<{ items: Announcement[] }>(`/content/me/offerings/${offeringId}/announcements`) : null,
  ]);
  const frame = (title: string, c: React.ReactNode) => (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="courses" title={title}>
      {c}
    </StudentFrame>
  );
  if (!r.ok) {
    const t = learnErrorText(r.status, r.error);
    return frame(
      "My courses",
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind={r.status === 403 ? "no-access" : "error"} headingLevel={1} title={t.title} action={r.status === 0 || r.status >= 500 ? <RetryButton variant="secondary" /> : r.status === 403 ? <ButtonLink href="/registration">Go to registration</ButtonLink> : <ButtonLink href="/courses" variant="secondary">My courses</ButtonLink>}>
          {t.body}
        </PageState>
      </section>,
    );
  }
  const o = r.data;
  const base = `/courses/${o.id}`;
  // B9: the course's forum (made the first time anyone opens it).
  const forum = tab === "forum" && o.course.id ? await apiGet<Forum>(`/support/forums/courses/${o.course.id}`) : null;
  const announcements = anns?.ok ? anns.data.items : o.announcements;
  return frame(
    o.course.code,
    <>
      <FreshProgress />
      <Crumbs items={[{ label: "My courses", href: "/courses" }, { label: o.course.code }]} />
      <div className="flex flex-col gap-4 md:flex-row md:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-h2 text-ink">
            {o.course.code} · {o.course.title}
          </h1>
          <p className="text-body text-ink-2">
            {[o.lecturer?.fullName, o.course.units ? `${o.course.units} units` : null, o.semester.label].filter(Boolean).join(" · ")}
          </p>
        </div>
        {!o.empty ? <MiniProgress className="md:w-72" label={`Course progress · ${o.progress.label.replace(/ · \d+%$/, "")}`} percent={o.progress.percent} /> : null}
      </div>
      {o.continue ? (
        <Banner
          tone="info"
          icon="play_circle"
          title={`Continue: ${o.continue.title}`}
          action={
            <Link href={`${base}/items/${o.continue.itemId}`} className="inline-flex min-h-12 items-center underline-offset-4 hover:underline md:min-h-0">
              Resume at {clock(o.continue.positionSeconds)}
            </Link>
          }
        >
          Week {o.continue.weekNumber}. We saved your place.
        </Banner>
      ) : null}
      <TabLinks
        label="Course sections"
        active={tab}
        tabs={[
          { key: "weeks", label: "Weeks", href: base },
          { key: "announcements", label: `Announcements${o.announcements.length ? ` (${o.announcements.length})` : ""}`, href: `${base}?tab=announcements` },
          { key: "forum", label: "Forum", href: `${base}?tab=forum` },
          { key: "about", label: "About", href: `${base}?tab=about` },
        ]}
      />
      {tab === "weeks" ? (
        o.empty ? (
          <section className="rounded-lg border border-line bg-surface">
            <PageState kind="empty" title="Nothing here yet">
              {o.emptyMessage ?? "Your lecturer has not added anything to this course yet. You will get a notification when the first week is ready."}
            </PageState>
          </section>
        ) : (
          <ul aria-label="Weeks" className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface">
            {o.weeks.map((w) => {
              const inner = (
                <>
                  <Icon name={!w.open ? "lock" : w.done ? "check_circle" : "radio_button_unchecked"} size={24} className={!w.open ? "text-icon-2" : w.done ? "text-success" : "text-brand"} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={w.open ? "text-label-lg text-ink" : "text-label-lg text-ink-2"}>
                      Week {w.number} · {w.title}
                    </span>
                    <span className="text-body-sm text-ink-2">{!w.open ? (w.openLabel ?? "Not open yet") : w.itemsTotal ? `${w.itemsDone} of ${w.itemsTotal} done` : "Nothing added yet"}</span>
                  </span>
                  {!w.open ? <Badge tone="neutral">Locked</Badge> : w.done ? <Badge tone="success">Completed</Badge> : w.itemsDone > 0 || w.current ? <Badge tone="warning">In progress</Badge> : null}
                  <Icon name="chevron_right" className="text-icon-2" />
                </>
              );
              return (
                <li key={w.id} className="border-b border-line last:border-0">
                  <Link href={`${base}/weeks/${w.id}`} className="flex items-center gap-3 p-4 hover:bg-subtle" aria-label={`Week ${w.number}: ${w.title}${w.open ? "" : `, ${w.openLabel ?? "not open yet"}`}`}>
                    {inner}
                  </Link>
                </li>
              );
            })}
          </ul>
        )
      ) : tab === "forum" ? (
        forum?.ok ? (
          <ForumThreads forum={forum.data} sp={sp} here={base} threadBase="/forum/threads" extra={{ tab: "forum" }} />
        ) : (
          <section className="rounded-lg border border-line bg-surface">
            <PageState kind={forum?.status === 403 ? "no-access" : "error"} title={forum?.status === 403 ? "This forum is for the course's students" : "We could not load the forum"} action={forum?.status === 403 ? undefined : <RetryButton variant="secondary" />}>
              {forum && !forum.ok && forum.status === 403 ? forum.error.message : "Check your connection and try again."}
            </PageState>
          </section>
        )
      ) : tab === "announcements" ? (
        announcements.length ? (
          <ul className="flex flex-col gap-3">
            {announcements.map((a) => (
              <li key={a.id}>
                <AnnouncementCard a={a} />
              </li>
            ))}
          </ul>
        ) : (
          <section className="rounded-lg border border-line bg-surface">
            <PageState kind="empty" icon="campaign" title="No announcements yet">
              When {o.lecturer?.fullName ?? "your lecturer"} posts one, you get it here, in the bell and by email.
            </PageState>
          </section>
        )
      ) : (
        <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-h4 text-ink">About this course</h2>
            <p className="text-body text-ink whitespace-pre-line">{o.about.outline || "Your lecturer has not written an outline yet."}</p>
          </div>
          {o.about.objectives.length ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-label-lg text-ink">By the end you can</h3>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-body text-ink">
                {o.about.objectives.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {o.about.assessment ? (
            <p className="rounded-md bg-subtle p-3 text-body text-ink-2">
              <span className="font-semibold text-ink">How it is assessed: </span>
              {o.about.assessment}
            </p>
          ) : null}
        </section>
      )}
    </>,
  );
}
