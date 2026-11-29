import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { clock12, lengthLabel, longDay, recordingHref } from "@/lib/b4";
import type { StudentClass } from "@/lib/types-b4";
import { StudentFrame } from "@/components/student/home";
import { JoinBox } from "@/components/live/join";
import { CopyButton } from "@/components/live/bits";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "Live class" };

/** C-02 class (Join, C-04 naming advice), E-17 cancelled, E-18 moved, E-19 joining after the end, E-20 no recording, E-21 Meet won't open. */
export default async function StudentLiveClass({ params }: PageProps<"/live-classes/[classId]">) {
  const s = await requireStudent();
  const { classId } = await params;
  const r = await apiGet<StudentClass>(`/live/me/classes/${classId}`);
  const frame = (c: React.ReactNode) => (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="classes" title="Live classes">
      {c}
    </StudentFrame>
  );
  if (!r.ok)
    return frame(
      <section className="rounded-lg border border-line bg-surface">
        {r.status === 404 ? (
          <PageState kind="error" headingLevel={1} title="We could not find that class" action={<ButtonLink href="/live-classes" variant="secondary">Go to Live classes</ButtonLink>}>
            It may have been removed. Your live classes list shows every class you can join.
          </PageState>
        ) : r.status === 403 ? (
          <PageState kind="no-access" headingLevel={1} action={<ButtonLink href="/registration" variant="secondary">Go to registration</ButtonLink>}>
            {r.error.message ?? "This class is for a course you are not registered for this semester."}
          </PageState>
        ) : (
          <PageState kind="error" headingLevel={1} action={<RetryButton variant="secondary" />}>
            We could not load this class. Check your connection and try again.
          </PageState>
        )}
      </section>,
    );
  const c = r.data;
  const cancelled = c.status === "CANCELLED";
  const ended = c.state === "ENDED";
  const rec = recordingHref(c.recording);
  const lecturerShort = c.lecturer?.replace(/^(Dr|Prof\.?|Mr|Mrs|Ms)\s+\S+\s+/, "$1 ") ?? "the lecturer";
  return frame(
    <>
      <nav aria-label="Breadcrumb" className="text-body-sm text-ink-2">
        <Link href="/live-classes" className="font-semibold text-brand hover:underline">
          Live classes
        </Link>{" "}
        › {c.course.code} · {c.title}
      </nav>
      {cancelled && c.cancelled ? (
        <Banner tone="danger" icon="block" title={`This class is cancelled`}>
          <span className="block">
            Cancelled by {c.cancelled.by}
            {c.cancelled.at ? ` on ${new Date(c.cancelled.at).toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })}` : ""}. You do not need to do anything.
          </span>
          {c.cancelled.message ? <q className="mt-1 block italic">{c.cancelled.message}</q> : null}
        </Banner>
      ) : null}
      {c.moved && !cancelled ? (
        <Banner tone="info" icon="event" title={`Moved from ${c.moved.fromLabel} to ${c.whenLabel}`}>
          {c.moved.message ? <q className="block italic">{c.moved.message}</q> : null}
          <span className="block">Your reminders follow the new time.</span>
        </Banner>
      ) : null}
      <div className="grid gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
            <p className="text-overline text-ink-2">{longDay(c.date).toUpperCase()}</p>
            <h1 className={`text-h2 text-ink ${cancelled ? "line-through decoration-2" : ""}`}>{c.title}</h1>
            <p className="text-body text-ink-2">
              <span className="font-mono">{c.course.code}</span> · {c.course.title}
              {c.lecturer ? ` · ${c.lecturer}` : ""}
            </p>
            <p className="text-label-lg text-ink">
              {clock12(c.startTime)} – {clock12(c.endTime)} ({lengthLabel(Math.round((Date.parse(c.endsAt) - Date.parse(c.startsAt)) / 60000))}) · Lagos time
            </p>
            <p className="flex items-center gap-1.5 text-body-sm text-ink-2">
              <Icon name="videocam" size={16} className="text-icon-2" /> {c.modeLabel}
            </p>
            <JoinBox c={c} />
            {ended ? (
              <div className="flex flex-col gap-2 rounded-md bg-subtle p-3">
                <p className="text-label text-ink">This class has ended</p>
                {c.attendance ? <p className="text-body text-ink-2">{c.attendance.label}{c.attendance.status === "ABSENT" ? " · under 30 minutes counts as absent" : ""}.</p> : null}
                {rec ? (
                  <ButtonLink href={rec} leadingIcon="play_circle" className="w-fit">
                    {`Watch the recording${c.recording?.weekNumber ? ` · Week ${c.recording.weekNumber}` : ""}`}
                  </ButtonLink>
                ) : c.recording?.status === "NOT_RECORDED" || c.recording?.status === "NOT_FOUND" ? (
                  <p className="text-body text-ink-2">This class was not recorded. Ask {lecturerShort} or a classmate for notes; the course week has the slides and readings.</p>
                ) : (
                  <p className="text-body text-ink-2">{(c.recording?.label ?? "The recording will be on the course page within a day").replace(/\.?$/, ".")} We tell you when it is ready.</p>
                )}
              </div>
            ) : null}
          </section>
          {c.note ? (
            <section className="flex flex-col gap-1 rounded-lg bg-brand-subtle p-4 sm:p-5">
              <p className="text-overline text-ink-2">FROM {lecturerShort.toUpperCase()}</p>
              <p className="text-body text-ink whitespace-pre-line">{c.note}</p>
            </section>
          ) : null}
        </div>
        {!cancelled ? (
          <aside className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <h2 className="text-h4 text-ink">Good to know</h2>
            {c.joinAs ? (
              <div className="flex flex-col gap-1">
                <p className="flex items-center gap-2 text-label text-ink">
                  <Icon name="badge" className="text-icon-2" /> Your attendance
                </p>
                <p className="text-body-sm text-ink-2">Join with your name and matric number so you are counted:</p>
                <div className="flex flex-wrap items-center gap-1 rounded-md bg-subtle px-3 py-1">
                  <span className="min-w-0 flex-1 text-label text-ink">{c.joinAs}</span>
                  <CopyButton value={c.joinAs} />
                </div>
                <p className="text-body-sm text-ink-2">Stay 30 minutes or more to be marked present.</p>
              </div>
            ) : null}
            <div className="flex flex-col gap-1">
              <p className="flex items-center gap-2 text-label text-ink">
                <Icon name="speed" className="text-icon-2" /> About 150 MB an hour
              </p>
              <p className="text-body-sm text-ink-2">With your camera off. Video on uses about 700 MB.</p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="flex items-center gap-2 text-label text-ink">
                <Icon name="movie" className="text-icon-2" /> Recording
              </p>
              <p className="text-body-sm text-ink-2">If the lecturer records, it goes on the course page, usually within a day.</p>
            </div>
            {c.reminders ? (
              <div className="flex flex-col gap-1">
                <p className="flex items-center gap-2 text-label text-ink">
                  <Icon name="notifications" className="text-icon-2" /> Reminders
                </p>
                <p className="text-body-sm text-ink-2">{c.reminders}</p>
              </div>
            ) : null}
            <details className="group rounded-md bg-subtle p-3">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-label text-brand md:min-h-0">
                <Icon name="help" className="text-brand" /> The meeting does not open?
              </summary>
              <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-body-sm text-ink-2">
                <li>Press Join, then Copy link and paste it into Chrome.</li>
                <li>On a phone, install the {c.modeLabel.includes("Zoom") ? "Zoom" : c.modeLabel.includes("Teams") ? "Microsoft Teams" : "Google Meet"} app, then press Join again.</li>
                <li>You do not need a Google account for Meet. If it asks you to sign in, choose &quot;Join as a guest&quot; or type your name.</li>
                <li>Still stuck? Tell your study centre; your lecturer can correct your attendance.</li>
              </ul>
            </details>
          </aside>
        ) : null}
      </div>
    </>,
  );
}
