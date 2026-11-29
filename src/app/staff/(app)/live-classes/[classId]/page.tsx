import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { STATE_TONE, beforeEnd } from "@/lib/b4";
import type { TeachCourses } from "@/lib/types-b3";
import type { LiveClass } from "@/lib/types-b4";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { AutoRefresh, ClassActions, LinkFailed, StartButton } from "@/components/live/class-actions";
import { CopyButton } from "@/components/live/bits";
import { RecordingCard } from "@/components/live/recording";

export const metadata: Metadata = { title: "Live class" };

/** LC-03 class page and its states: link failed (LC-03b), moved (LC-03c), cancelled (LC-03d), live now (LC-03e), ended with attendance and recording (LC-05 …). */
export default async function LiveClassPage({ params, searchParams }: PageProps<"/staff/live-classes/[classId]">) {
  const { classId } = await params;
  const sp = await searchParams;
  const r = await apiGet<LiveClass>(`/live/classes/${classId}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the class" />;
  const c = r.data;
  const ended = c.state === "ENDED";
  const cancelled = c.status === "CANCELLED";
  // The course's offering (for the recording's hand upload into a week).
  const offerings = ended && c.canEdit ? await apiGet<TeachCourses>("/content/courses") : null;
  const offeringId = c.recording?.offeringId ?? (offerings?.ok ? (offerings.data.items.find((o) => o.course.id === c.course.id || o.course.code === c.course.code)?.offeringId ?? null) : null);
  const done = typeof sp.done === "string" ? sp.done : null;
  const att = c.attendance;
  return (
    <>
      <AutoRefresh c={c} />
      <nav aria-label="Breadcrumb" className="text-body-sm text-ink-2">
        <Link href="/staff/live-classes" className="font-semibold text-brand hover:underline">
          Live classes
        </Link>{" "}
        › {c.course.code} · {c.title}
      </nav>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-h2 text-ink">
            <span className={cancelled ? "line-through decoration-2" : ""}>
              {c.course.code} · {c.title}
            </span>
            {cancelled ? <Badge tone="danger">Cancelled</Badge> : c.linkStatus === "FAILED" ? <Badge tone="danger">Meet link failed</Badge> : <Badge tone={STATE_TONE[c.state]}>{c.stateLabel}</Badge>}
          </h1>
          <p className="text-body text-ink-2">
            {c.whenLabel} · Lagos time{c.ofCount > 1 ? ` · weekly, class ${c.number} of ${c.ofCount}` : " · one class"} · {c.students.toLocaleString("en-NG")} students
          </p>
        </div>
        <ClassActions c={c} />
      </div>
      {done ? <Banner tone="success" title={done} /> : null}
      {c.state === "LIVE" && !cancelled ? (
        <Banner tone="success" icon="videocam" title={c.stateLabel}>
          {c.mode === "GOOGLE_MEET" ? "Have you pressed Record in Meet? We collect the recording from your Drive after the class." : "Remember to record in Teams or Zoom, then upload the recording here after the class."}
        </Banner>
      ) : null}
      {cancelled && c.cancelled ? (
        <Banner tone="danger" icon="block" title={`Cancelled by ${c.cancelled.by}${c.cancelled.told != null ? ` · ${c.cancelled.told} students told` : ""}`}>
          {c.cancelled.message ? <q className="block italic">{c.cancelled.message}</q> : null}
          <span className="block">Reminders stopped. {beforeEnd(c.endsAt) && c.canEdit ? "You can put the class back on until its end time." : ""}</span>
        </Banner>
      ) : null}
      {c.moved && !cancelled ? (
        <Banner tone="info" icon="event" title={`Moved from ${c.moved.fromLabel}`}>
          {c.moved.message ? <q className="block italic">{c.moved.message}</q> : null}
          Students were told at once; reminders follow the new time.
        </Banner>
      ) : null}
      {c.linkStatus === "FAILED" && !cancelled ? <LinkFailed c={c} /> : null}

      <div className="grid gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-labelledby="meet" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <h2 id="meet" className="flex-1 text-h4 text-ink">
                {c.mode === "GOOGLE_MEET" ? "Google Meet" : "Meeting link"}
              </h2>
              <span className="text-body-sm text-ink-2">{c.modeLabel}</span>
            </div>
            {c.joinUrl ? (
              <div className="flex flex-wrap items-center gap-2">
                <a href={c.joinUrl} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-body-lg font-semibold text-brand hover:underline">
                  {c.joinUrl.replace(/^https?:\/\//, "")}
                </a>
                <CopyButton value={c.joinUrl} />
              </div>
            ) : (
              <p className="text-body text-ink-2">No link yet.</p>
            )}
            <ul className="flex flex-col gap-2 text-body text-ink-2">
              {c.mode === "GOOGLE_MEET" ? (
                <>
                  <li className="flex gap-2">
                    {c.access === "OPEN" ? (
                      <>
                        <Icon name="lock_open" className="text-icon-2" /> Open access: students join straight away, no &quot;Ask to join&quot;.
                      </>
                    ) : (
                      <>
                        <Icon name="lock" className="text-icon-2" /> Students without a Google account wait for you to let them in (Google&apos;s setting for this account).
                      </>
                    )}
                  </li>
                  <li className="flex gap-2">
                    <Icon name="radio_button_checked" className="text-icon-2" /> Press Record when you start. We collect the recording from your Drive after class.
                  </li>
                </>
              ) : (
                <li className="flex gap-2">
                  <Icon name="upload_file" className="text-icon-2" /> After class, upload the participant list (CSV) for attendance and the recording for the course page.
                </li>
              )}
              <li className="flex gap-2">
                <Icon name="badge" className="text-icon-2" /> Students are asked to join as &quot;Name 24/0153&quot; (their matric number&apos;s last part) so attendance matches.
              </li>
            </ul>
            {c.canStart && !cancelled && c.linkStatus === "READY" && c.state !== "ENDED" && c.state !== "UPCOMING" ? <StartButton c={c} label={c.state === "LIVE" ? "Open the meeting again" : undefined} /> : null}
          </section>
          {c.note ? (
            <section className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4 sm:p-5">
              <h2 className="text-overline text-ink-3">NOTE TO STUDENTS</h2>
              <p className="text-body text-ink whitespace-pre-line">{c.note}</p>
            </section>
          ) : null}
          {ended && !cancelled && att ? (
            <section aria-labelledby="att" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Icon name="groups" className="text-brand" />
                <h2 id="att" className="flex-1 text-h4 text-ink">
                  Attendance
                </h2>
                {att.source ? <span className="text-body-sm text-ink-2">from {att.source === "MEET" ? "Google Meet" : "the uploaded list"}</span> : null}
              </div>
              {att.status === "READY" ? (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      ["Present", att.present, "text-success-ink"],
                      ["Absent", att.absent, "text-danger"],
                      ["Names to check", att.namesToCheck, att.namesToCheck ? "text-warning-ink" : "text-ink"],
                    ].map(([k, v, cls]) => (
                      <div key={k as string} className="flex flex-col rounded-md bg-subtle p-3">
                        <span className={`text-h3 ${cls}`}>{v}</span>
                        <span className="text-body-sm text-ink-2">{k}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-body-sm text-ink-2">{att.label}</p>
                </>
              ) : (
                <p className="text-body text-ink-2">{att.label}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <ButtonLink href={`/staff/live-classes/${c.id}/attendance`} size="sm" variant={att.status === "READY" ? "primary" : "secondary"} leadingIcon="fact_check">
                  {att.status === "READY" ? (att.namesToCheck ? `Open attendance · ${att.namesToCheck} name${att.namesToCheck === 1 ? "" : "s"} to check` : "Open attendance") : c.mode === "LINK" || att.status === "NOT_AVAILABLE" ? "Upload the participant list" : "Open attendance"}
                </ButtonLink>
              </div>
            </section>
          ) : null}
        </div>
        <div className="flex flex-col gap-4">
          <section aria-labelledby="told" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <h2 id="told" className="text-h4 text-ink">
              Students
            </h2>
            <Row title="Told about the class" sub={c.told?.label ?? (c.linkStatus === "FAILED" ? "Not yet: students are told once there is a link" : "Not told (you chose not to)")} badge={c.told ? <Badge tone="success">Sent</Badge> : <Badge>Not sent</Badge>} />
            {c.reminders ? (
              <>
                <Row title="1 day before" sub={c.reminders.dayBefore === "SKIPPED" ? (c.reminders.dayBeforeNote ?? "Skipped: the class was scheduled or moved less than 24 hours ahead") : lagosAt(c.reminders.dayBeforeAt ?? new Date(Date.parse(c.startsAt) - 86_400_000).toISOString())} badge={<ReminderBadge s={c.reminders.dayBefore} />} />
                <Row title="30 minutes before" sub={c.reminders.soon === "SKIPPED" ? (c.reminders.soonNote ?? "Skipped: the class was scheduled or moved less than 30 minutes ahead") : lagosAt(c.reminders.soonAt ?? new Date(Date.parse(c.startsAt) - 30 * 60_000).toISOString())} badge={<ReminderBadge s={c.reminders.soon} />} />
                <p className="text-body-sm text-ink-2">{c.reminders.label}</p>
              </>
            ) : null}
          </section>
          {!cancelled ? <RecordingCard c={c} offeringId={offeringId} /> : null}
        </div>
      </div>
    </>
  );
}

function lagosAt(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(",", " ·");
}

function Row({ title, sub, badge }: { title: string; sub: string; badge: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-label text-ink">{title}</p>
        <p className="text-body-sm text-ink-2">{sub}</p>
      </div>
      {badge}
    </div>
  );
}

function ReminderBadge({ s }: { s: string }) {
  if (s === "SENT") return <Badge tone="success">Sent</Badge>;
  if (s === "DUE") return <Badge tone="neutral">Queued</Badge>;
  if (s === "STOPPED") return <Badge tone="danger">Stopped</Badge>;
  return <Badge tone="neutral">Skipped</Badge>;
}
