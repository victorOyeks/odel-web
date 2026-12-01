import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { formatDate } from "@/lib/format";
import { TRANSCRIPT_TONE } from "@/lib/b10";
import type { TranscriptRequest } from "@/lib/types-b10";
import { StudentFrame } from "@/components/student/home";
import { StudentResultsTabs } from "@/components/results/student";
import { RequestTranscript } from "@/components/b10/transcripts";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "My transcripts" };

/** TR-00 my transcripts (past requests and their status) and TR-01 / TR-01b a new request. */
export default async function MyTranscripts() {
  const s = await requireStudent();
  const r = await apiGet<{ items: TranscriptRequest[] }>("/results/me/transcripts");
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="results" title="Transcripts">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-h2 text-ink">My transcripts</h1>
          <p className="text-body text-ink-2">Official transcripts for schools and employers, and copies for your own records</p>
        </div>
        {r.ok ? <RequestTranscript /> : null}
      </div>
      <StudentResultsTabs active="transcripts" />
      {!r.ok ? (
        <section className="rounded-lg border border-line bg-surface">
          {r.status === 403 && r.error.error === "feature_off" ? (
            <PageState kind="no-access">{r.error.message ?? "Transcripts are switched off for your university. Ask the ODeL office."}</PageState>
          ) : (
            <PageState kind="error" action={<RetryButton variant="secondary" />}>
              We could not load your transcripts. Check your connection and try again.
            </PageState>
          )}
        </section>
      ) : r.data.items.length ? (
        <ul className="flex flex-col gap-3">
          {r.data.items.map((t) => (
            <li key={t.id}>
              <Link href={`/results/transcripts/${t.id}`} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 hover:border-brand sm:flex-row sm:items-center">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-brand">
                  <Icon name="description" size={24} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-label-lg text-ink">{`${t.number} · ${t.typeLabel}`}</span>
                  <span className="text-body text-ink-2">{`${t.receiverName ? `To ${t.receiverName}` : t.deliveryLabel ?? "For you"} · asked ${formatDate(t.createdAt.slice(0, 10))} · ${t.feeLabel}`}</span>
                </span>
                <Badge tone={TRANSCRIPT_TONE[t.status] ?? "neutral"}>{t.statusLabel}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="empty" icon="description" title="No transcript requests yet" action={<RequestTranscript />}>
            Ask for an official transcript for a school, employer or scholarship, or a student copy for yourself. It covers every semester you have results for.
          </PageState>
        </section>
      )}
    </StudentFrame>
  );
}
