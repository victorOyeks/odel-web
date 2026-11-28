import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { KIND_LABEL } from "@/lib/b3";
import type { MyItemDetail, MyOffering, MyWeekDetail } from "@/lib/types-b3";
import { StudentFrame } from "@/components/student/home";
import { Crumbs, KindIcon, learnErrorText } from "@/components/learn/bits";
import { AudioView, DocumentView, LinkView, PageView } from "@/components/learn/item-views";
import { VideoPlayer } from "@/components/learn/video-player";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "Lesson" };

/** One item: L-06/L-07/L-08 video, E-10 not ready, L-09 PDF or slides, audio, L-05b link, L-09b page. Next item and the week beside it. */
export default async function ItemPage({ params }: PageProps<"/courses/[offeringId]/items/[itemId]">) {
  const { offeringId, itemId } = await params;
  const s = await requireStudent();
  const [r, o] = await Promise.all([apiGet<MyItemDetail>(`/content/me/items/${itemId}`), apiGet<MyOffering>(`/content/me/offerings/${offeringId}`)]);
  const code = o.ok ? o.data.course.code : "Course";
  const base = `/courses/${offeringId}`;
  const frame = (c: React.ReactNode) => (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="courses" title={code}>
      {c}
    </StudentFrame>
  );
  if (!r.ok) {
    const t = r.status === 409 ? { title: "This week is not open yet", body: r.error.message ?? "Come back when it opens." } : learnErrorText(r.status, r.error);
    return frame(
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind={r.status === 403 ? "no-access" : r.status === 409 ? "empty" : "error"} icon={r.status === 409 ? "lock" : undefined} headingLevel={1} title={t.title} action={r.status === 0 || r.status >= 500 ? <RetryButton variant="secondary" /> : <ButtonLink href={base} variant="secondary">Course home</ButtonLink>}>
          {t.body}
        </PageState>
      </section>,
    );
  }
  const d = r.data;
  const i = d.item;
  const week = await apiGet<MyWeekDetail>(`/content/me/weeks/${d.week.id}`);
  const weekHref = `${base}/weeks/${d.week.id}`;
  const nextHref = d.next ? `${base}/items/${d.next.id}` : null;
  const lecturer = o.ok ? o.data.lecturer?.fullName : null;

  let main: React.ReactNode;
  if (i.kind === "VIDEO") {
    main = d.playback ? (
      <VideoPlayer itemId={i.id} title={i.title} playback={d.playback} />
    ) : (
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind="empty" icon={d.notReady?.code === "video_failed" ? "play_disabled" : "hourglass_top"} title={d.notReady?.code === "video_failed" ? "This lecture could not be prepared" : "Being prepared for low data"} action={nextHref ? <ButtonLink href={nextHref} variant="secondary">Next: {d.next!.title}</ButtonLink> : <ButtonLink href={weekHref} variant="secondary">Back to Week {d.week.number}</ButtonLink>}>
          {d.notReady?.message ?? "Check back in about 20 minutes."}
        </PageState>
      </section>
    );
  } else if (i.kind === "PAGE") main = <PageView d={d} nextHref={nextHref} weekHref={weekHref} />;
  else if (i.kind === "LINK") main = <LinkView d={d} />;
  else if (!i.ready || !d.file)
    main = (
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind="empty" icon="hourglass_top" title="Not ready yet">
          {lecturer ?? "Your lecturer"} is still preparing this file. Check back later.
        </PageState>
      </section>
    );
  else if (i.kind === "AUDIO") main = <AudioView d={d} />;
  else main = <DocumentView d={d} />;

  return frame(
    <>
      <Crumbs items={[{ label: "My courses", href: "/courses" }, { label: code, href: base }, { label: `Week ${d.week.number}`, href: weekHref }, { label: i.title }]} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-h2 text-ink">{i.title}</h1>
            <p className="text-body text-ink-2">
              {[lecturer, i.meta, i.kind !== "VIDEO" && i.dataCost && !i.meta?.includes(i.dataCost) ? `data: ${i.dataCost}` : null].filter(Boolean).join(" · ")}
            </p>
          </div>
          {main}
          {d.next ? (
            <Link href={nextHref!} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-4 hover:bg-subtle">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-sm text-ink-2">Next in Week {d.week.number}</span>
                <span className="text-label-lg text-ink">
                  {d.next.title} · {KIND_LABEL[d.next.kind]}
                </span>
              </span>
              <Icon name="arrow_forward" className="text-brand" />
            </Link>
          ) : null}
        </div>
        {week.ok ? (
          <aside className="hidden flex-col overflow-hidden rounded-lg border border-line bg-surface lg:flex">
            <h2 className="border-b border-line p-4 text-h4 text-ink">
              Week {week.data.number} · {week.data.title}
            </h2>
            <ul>
              {week.data.items.map((x) => (
                <li key={x.id} className="border-b border-line last:border-0">
                  <Link href={`${base}/items/${x.id}`} aria-current={x.id === i.id ? "page" : undefined} className={x.id === i.id ? "flex items-center gap-3 bg-brand-subtle p-3" : "flex items-center gap-3 p-3 hover:bg-subtle"}>
                    <KindIcon kind={x.kind} ready={x.ready} done={!!x.progress?.done} className="size-9" />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-label text-ink">{x.title}</span>
                      <span className="text-body-sm text-ink-2">{x.meta}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </div>
    </>,
  );
}
