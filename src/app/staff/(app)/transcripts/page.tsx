import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import { formatDate } from "@/lib/format";
import { TRANSCRIPT_TONE } from "@/lib/b10";
import type { TranscriptList } from "@/lib/types-b10";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Transcripts" };

const CHIPS = [
  ["TO_CHECK", "To check"],
  ["ON_HOLD", "On hold"],
  ["SIGNED", "Signed"],
  ["REJECTED", "Not issued"],
  ["ALL", "All"],
] as const;

/** RX-01 transcript requests for the Registry: to check, on hold, signed, not issued; live search; paged. */
export default async function TranscriptsPage({ searchParams }: PageProps<"/staff/transcripts">) {
  const sp = await searchParams;
  const status = CHIPS.some(([k]) => k === one(sp, "status")) ? one(sp, "status") : "TO_CHECK";
  const q = one(sp, "q");
  const page = Number(one(sp, "page")) || 0;
  const r = await apiGet<TranscriptList>(`/results/transcripts${qs({ status, q, page, size: 25 })}`).then(expectSession);
  const header = <PageHeader title="Transcripts" subtitle="Check each request against the record, then sign it, hold it with a reason, or do not issue it." />;
  if (!r.ok)
    return (
      <>
        {header}
        <LoadFailed result={r} what="the transcript requests" />
      </>
    );
  const d = r.data;
  const href = (s: string, p = 0) => `/staff/transcripts${qs({ status: s === "TO_CHECK" ? null : s, q, page: p || null })}`;
  return (
    <>
      {header}
      <LiveSearchForm action="/staff/transcripts" label="Search transcript requests" className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {status !== "TO_CHECK" ? <input type="hidden" name="status" value={status} /> : null}
        <SearchBox placeholder="Name, matric number, TRN number or receiver" label="Search transcript requests" defaultValue={q} />
      </LiveSearchForm>
      <ChipLinks label="Which requests" active={status} chips={CHIPS.map(([k, label]) => ({ key: k, label: k === "ALL" ? label : `${label} ${d.counts[k] ?? 0}`, href: href(k) }))} />
      {d.items.length ? (
        <>
          <DataTable
            caption="Transcript requests"
            rows={d.items}
            rowKey={(x) => x.id}
            columns={[
              {
                header: "Request",
                cell: (x) => (
                  <span className="flex flex-col">
                    <Link href={`/staff/transcripts/${x.id}`} className="font-semibold text-ink hover:underline">
                      {`${x.number} · ${x.student.fullName}`}
                    </Link>
                    <span className="font-mono text-body-sm text-ink-2">{x.student.matricNumber}</span>
                  </span>
                ),
              },
              { header: "Kind", cell: (x) => x.typeLabel },
              { header: "Send to", cell: (x) => x.sendTo },
              { header: "Asked", cell: (x) => formatDate(x.createdAt.slice(0, 10)) },
              { header: "Status", cell: (x) => <Badge tone={TRANSCRIPT_TONE[x.status] ?? "neutral"}>{x.statusLabel}</Badge> },
            ]}
            rowAction={(x) => (
              <Link href={`/staff/transcripts/${x.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                {x.status === "TO_CHECK" ? "Check" : "Open"}<span className="sr-only"> {x.number}</span>
              </Link>
            )}
          />
          <Pager page={page} size={d.size} total={d.total} href={(p) => href(status, p)} noun="requests" />
        </>
      ) : (
        <EmptyCard title={q ? "No request matches" : status === "TO_CHECK" ? "Nothing to check" : "No requests here"} icon="description">
          {q ? "Try another name, matric number or TRN number." : status === "TO_CHECK" ? "New requests from students show here. We tell you by email when one arrives." : "Choose another chip to see other requests."}
        </EmptyCard>
      )}
    </>
  );
}
