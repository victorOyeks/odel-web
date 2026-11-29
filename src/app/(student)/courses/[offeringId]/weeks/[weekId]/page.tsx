import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MyOffering, MyWeekDetail } from "@/lib/types-b3";
import { StudentFrame } from "@/components/student/home";
import { FreshProgress } from "@/components/learn/fresh";
import { Crumbs, MiniProgress, StudentItemRow, learnErrorText } from "@/components/learn/bits";
import { ButtonLink } from "@/components/ui/button";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "Week" };

/** L-05 one week: the lecturer's note, the items in order with their data cost; E-16 when the week is not open yet. */
export default async function WeekPage({ params }: PageProps<"/courses/[offeringId]/weeks/[weekId]">) {
  const { offeringId, weekId } = await params;
  const s = await requireStudent();
  const [r, o] = await Promise.all([apiGet<MyWeekDetail>(`/content/me/weeks/${weekId}`), apiGet<MyOffering>(`/content/me/offerings/${offeringId}`)]);
  const code = o.ok ? o.data.course.code : "Course";
  const base = `/courses/${offeringId}`;
  const frame = (c: React.ReactNode) => (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="courses" title={code}>
      {c}
    </StudentFrame>
  );
  if (!r.ok) {
    if (r.status === 409 && r.error.error === "week_not_open") {
      const open = o.ok ? o.data.weeks.filter((w) => w.open).pop() : null;
      return frame(
        <>
          <Crumbs items={[{ label: "My courses", href: "/courses" }, { label: code, href: base }, { label: "Not open yet" }]} />
          <section className="rounded-lg border border-line bg-surface">
            <PageState
              kind="empty"
              icon="lock"
              headingLevel={1}
              title={(r.error as { openLabel?: string }).openLabel ?? "This week is not open yet"}
              action={open ? <ButtonLink href={`${base}/weeks/${open.id}`}>Go to Week {open.number}</ButtonLink> : <ButtonLink href={base} variant="secondary">Course home</ButtonLink>}
            >
              {r.error.message ?? "Come back when it opens."} We send you a notification when it opens.
            </PageState>
          </section>
        </>,
      );
    }
    const t = learnErrorText(r.status, r.error);
    return frame(
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind={r.status === 403 ? "no-access" : "error"} headingLevel={1} title={t.title} action={r.status === 0 || r.status >= 500 ? <RetryButton variant="secondary" /> : <ButtonLink href={base} variant="secondary">Course home</ButtonLink>}>
          {t.body}
        </PageState>
      </section>,
    );
  }
  const w = r.data;
  const pct = w.itemsTotal ? Math.round((w.itemsDone / w.itemsTotal) * 100) : 0;
  const lecturerFirst = w.lecturer?.fullName ?? "your lecturer";
  return frame(
    <>
      <FreshProgress />
      <Crumbs items={[{ label: "My courses", href: "/courses" }, { label: code, href: base }, { label: `Week ${w.number}` }]} />
      <h1 className="text-h2 text-ink">
        Week {w.number} · {w.title}
      </h1>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {w.note ? (
            <section className="flex flex-col gap-1 rounded-lg bg-brand-subtle p-4">
              <p className="text-overline text-ink-2 uppercase">Note from {lecturerFirst}</p>
              <p className="text-body text-ink">{w.note}</p>
            </section>
          ) : null}
          {w.empty ? (
            <section className="rounded-lg border border-line bg-surface">
              <PageState kind="empty" title="Nothing here yet" action={<ButtonLink href={base} variant="secondary">Course home</ButtonLink>}>
                {w.emptyMessage ?? `${lecturerFirst} has not added this week's materials.`}
              </PageState>
            </section>
          ) : (
            <ul aria-label={`Week ${w.number} materials`} className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface">
              {w.items.map((i) => (
                <StudentItemRow key={i.id} item={i} href={`${base}/items/${i.id}`} />
              ))}
            </ul>
          )}
        </div>
        <aside className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
          <h2 className="text-h4 text-ink">This week</h2>
          <MiniProgress label={w.progressLabel} percent={pct} />
          <p className="text-body-sm text-ink-2">Videos count as done when you have watched 90%. Notes and links count when you open them.</p>
          <p className="text-body-sm text-ink-3">Each item shows how much data it uses before you open it. Videos start at 360p.</p>
        </aside>
      </div>
    </>,
  );
}
