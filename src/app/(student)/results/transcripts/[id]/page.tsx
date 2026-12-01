import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { formatDate } from "@/lib/format";
import { dayTimeLabel, TRANSCRIPT_TONE } from "@/lib/b10";
import type { TranscriptRequest } from "@/lib/types-b10";
import { StudentFrame } from "@/components/student/home";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/nav-bits";
import { PageState } from "@/components/ui/page-state";

export const metadata: Metadata = { title: "Transcript request" };

/** TR-02 the request's status (checked, on hold, signed, not issued) · TR-03 signed: the code and the watermarked copy to download. */
export default async function TranscriptRequestPage({ params, searchParams }: PageProps<"/results/transcripts/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStudent();
  const r = await apiGet<TranscriptRequest>(`/results/me/transcripts/${encodeURIComponent(id)}`);
  const t = r.ok ? r.data : null;
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="results" title="Transcript">
      <TextLink href="/results/transcripts">← My transcripts</TextLink>
      {!t ? (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="empty" icon="description" title="We could not find this request" action={<ButtonLink href="/results/transcripts" variant="secondary">My transcripts</ButtonLink>}>
            Go back to your transcripts and open it from the list.
          </PageState>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 flex-1 text-h2 text-ink">{`${t.number} · ${t.typeLabel}`}</h1>
            <Badge tone={TRANSCRIPT_TONE[t.status] ?? "neutral"}>{t.statusLabel}</Badge>
          </div>
          {sp.sent ? <Banner tone="success" title={`Request sent · ${t.number}`}>The Registry checks it within 5 working days. We tell you by email and in the app.</Banner> : null}
          {t.status === "ON_HOLD" ? (
            <Banner tone="warning" title={`On hold · ${t.holdReason ?? "the Registry needs something from you"}`}>
              {t.holdMessage ?? "Contact the Registry to sort it out. Your request carries on once the hold is released."}
            </Banner>
          ) : null}
          {t.status === "REJECTED" ? (
            <Banner tone="danger" title="Not issued">
              {`${t.rejectedReason ?? ""} Contact the Registry if you have questions; they arrange a refund if you paid.`}
            </Banner>
          ) : null}
          {t.status === "SIGNED" && t.code ? (
            <section className="flex flex-col gap-3 rounded-lg border-2 border-success bg-surface p-4 sm:flex-row sm:items-center sm:p-5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-success-subtle">
                <Icon name="task_alt" size={24} className="text-success" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-label-lg text-ink">{`${t.statusLabel}${t.signedAt ? ` · ${dayTimeLabel(t.signedAt)}` : ""}`}</span>
                <span className="text-body text-ink-2">
                  Verification code <span className="font-mono text-ink">{t.code}</span> · anyone can check it at /verify-results
                </span>
              </span>
              {t.canDownload ? (
                <a href={`/api/v1/results/me/transcripts/${t.id}/transcript.pdf`} className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-brand px-4 text-label text-white hover:brightness-110">
                  <Icon name="download" /> Download my copy (PDF)
                </a>
              ) : null}
            </section>
          ) : null}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
            <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
              <h2 className="text-h4 text-ink">Progress</h2>
              <ol className="flex flex-col gap-3">
                {t.steps.map((x) => (
                  <li key={x.key} className="flex items-start gap-3">
                    <Icon name={x.done ? "check_circle" : "radio_button_unchecked"} size={24} className={x.done ? (x.key === "ON_HOLD" ? "text-warning" : x.key === "REJECTED" ? "text-danger" : "text-success") : "text-icon-2"} />
                    <span className="flex flex-col">
                      <span className={`text-body-lg ${x.done ? "text-ink" : "text-ink-2"}`}>{x.label}</span>
                      {x.at ? <span className="text-body-sm text-ink-2">{dayTimeLabel(x.at)}</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
            <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
              <h2 className="text-h4 text-ink">The request</h2>
              <dl className="grid gap-2 sm:grid-cols-2">
                {[
                  ["Kind", t.typeLabel],
                  ["Delivery", t.deliveryLabel ?? "Download (watermarked)"],
                  ...(t.receiverName ? [["Receiver", t.receiverName]] : []),
                  ...(t.receiverEmail ? [["Receiver's email", t.receiverEmail]] : []),
                  ...(t.address ? [["Address", t.address]] : []),
                  ...(t.purpose ? [["For", t.purpose]] : []),
                  ["Fee", t.feeLabel],
                  ["Asked", formatDate(t.createdAt.slice(0, 10))],
                ].map(([k, v]) => (
                  <div key={k} className="flex flex-col rounded-md bg-subtle p-3">
                    <dt className="text-body-sm text-ink-2">{k}</dt>
                    <dd className="text-body text-ink break-words">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </>
      )}
    </StudentFrame>
  );
}
