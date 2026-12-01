import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { dayTimeLabel, REVIEW_TONE, timeLabel } from "@/lib/b10";
import type { SittingDetail } from "@/lib/types-b10";
import { PageHeader } from "@/components/shell/page-header";
import { Card, LoadFailed } from "@/components/staff/load-state";
import { Facts } from "@/components/b7/bits";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/nav-bits";
import { DecideSitting, PhotoGrid } from "@/components/b10/proctoring";

export const metadata: Metadata = { title: "Online sitting" };

const WARN = new Set(["TAB_SWITCH", "BLUR", "COPY", "PASTE", "OTHER_DEVICE", "NO_SNAPSHOT", "FLAGGED"]);

/** PR-02 one sitting: flags, the check, the timeline of events, the photos (PR-02d), Decide (PR-02b), the panel outcome (PR-04b). */
export default async function SittingPage({ params, searchParams }: PageProps<"/staff/proctoring/[sittingId]">) {
  const { sittingId } = await params;
  const done = (await searchParams).done;
  const r = await apiGet<SittingDetail>(`/exam/proctoring/sittings/${encodeURIComponent(sittingId)}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the sitting" />;
  const d = r.data;
  const review = d.review;
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href={`/staff/proctoring?exam=${d.examId}`}>← Online exam review</TextLink>
        <PageHeader
          title={d.student.fullName}
          subtitle={`${d.student.matricNumber} · ${d.student.centre ?? ""} · ${d.course.code} ${d.course.title} · ${dayTimeLabel(d.startedAt)} – ${timeLabel(d.submittedAt)}`}
          actions={
            <span className="flex flex-wrap items-center gap-2">
              {review ? <Badge tone={REVIEW_TONE[review.status] ?? "neutral"}>{review.label}</Badge> : null}
              {d.canDecide ? <DecideSitting d={d} kind="decision" /> : null}
              {d.canRecordOutcome ? <DecideSitting d={d} kind="outcome" /> : null}
            </span>
          }
        />
      </div>
      {typeof done === "string" ? <Banner tone="success" title={done} /> : null}
      {d.flags.length ? (
        <Banner tone="warning" title={`${d.flags.length} flag${d.flags.length === 1 ? "" : "s"}`} icon="flag">
          <ul className="list-disc pl-5">
            {d.flags.map((f) => (
              <li key={f.code}>{f.label}</li>
            ))}
          </ul>
        </Banner>
      ) : null}
      {review?.note ? (
        <Banner tone={review.status === "CLEARED" ? "success" : "info"} title={`${review.label}${review.by ? ` · ${review.by}` : ""}${review.at ? ` · ${dayTimeLabel(review.at)}` : ""}`}>
          {review.note}
        </Banner>
      ) : null}
      {d.outcome ? (
        <Banner tone={d.outcome.status === "CLEARED" ? "success" : "danger"} title={`${d.outcome.label}${d.outcome.by ? ` · recorded by ${d.outcome.by}` : ""}`}>
          {d.outcome.note}
        </Banner>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <Card title={`Photos (${d.snapshotCount})`}>
          {d.photos.length ? <PhotoGrid photos={d.photos} /> : <p className="text-body text-ink-2">No photos reached us from this sitting.</p>}
          <p className="text-body-sm text-ink-2">Photo links last 10 minutes. Reload the page to see them again later.</p>
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="The sitting">
            <Facts
              items={[
                { label: "Camera check", value: d.check ? `${d.check.cameraOk ? "Camera allowed" : "Camera blocked"} · ${d.check.browser ?? ""}${d.check.screenWidth ? ` · ${d.check.screenWidth} × ${d.check.screenHeight}` : ""}` : "–" },
                { label: "Agreed to the rules", value: timeLabel(d.consentAt) },
                { label: "Submitted", value: `${timeLabel(d.submittedAt)}${d.submitReason === "TIME_UP" ? " · time up" : d.submitReason === "WARNINGS" ? " · after the last warning" : ""}` },
                { label: "Warnings", value: String(d.warnings) },
                { label: "Tab switches", value: String(d.tabSwitches) },
                { label: "Other devices", value: d.otherDevices ? `${d.otherDevices} refused` : "None" },
              ]}
            />
          </Card>
          <Card title="Timeline">
            <ol className="flex flex-col gap-3">
              {d.timeline.map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-20 shrink-0 font-mono text-body-sm text-ink-2">{timeLabel(t.at, true)}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className={`inline-flex items-center gap-1 text-body ${WARN.has(t.kind) ? "text-danger" : "text-ink"}`}>
                      {WARN.has(t.kind) ? <Icon name="warning" size={16} /> : null}
                      {t.label}
                    </span>
                    {t.detail ? <span className="text-body-sm text-ink-2">{t.detail}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
      {!d.canDecide && review?.status === "PENDING" ? <p className="text-body-sm text-ink-2">Only the exam officer of the course (or the ODeL admin) decides on a flagged sitting. You can read it.</p> : null}
    </>
  );
}
