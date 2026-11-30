import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { dayTimeLabel, timeLabel } from "@/lib/b10";
import type { SupportAccount, SupportViewRow } from "@/lib/types-b10";
import { PageHeader } from "@/components/shell/page-header";
import { Card, LoadFailed } from "@/components/staff/load-state";
import { StartSupportView } from "@/components/b10/console";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";
import { SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Support view" };

const STATUS: Record<string, ["success" | "neutral" | "warning", string]> = { ACTIVE: ["success", "Open"], ENDED: ["neutral", "Ended"], EXPIRED: ["warning", "Time ran out"] };

/** SA-08 find an account (any university), SA-08b start a read-only view with a reason and a ticket; past and open views. */
export default async function SupportPage({ searchParams }: PageProps<"/console/support">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = Math.max(0, Number(sp.page) || 0);
  const [found, views] = await Promise.all([
    q.length >= 2 ? apiGet<{ items: SupportAccount[] }>(`/platform/support-views/accounts?q=${encodeURIComponent(q)}`) : Promise.resolve(null),
    apiGet<{ items: SupportViewRow[]; page: number; size: number; total: number }>(`/platform/support-views?page=${page}&size=25`).then(expectSession),
  ]);
  return (
    <>
      <PageHeader title="Support view" subtitle="See a user's account details and recent activity, read-only, for up to 30 minutes. A reason and a ticket are required; every view is logged." />
      {typeof sp.ended === "string" ? <Banner tone="success" title={`Support view ended${sp.ended ? ` · ${sp.ended}` : ""} · logged`} /> : null}
      <LiveSearchForm action="/support" label="Find an account" className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchBox placeholder="Name, email or matric number" label="Find an account" defaultValue={q} />
      </LiveSearchForm>
      {found ? (
        found.ok ? (
          found.data.items.length ? (
            <DataTable
              caption="Accounts found"
              rows={found.data.items}
              rowKey={(a) => a.id}
              columns={[
                { header: "Account", cell: (a) => <span className="flex flex-col"><span className="text-label text-ink">{a.fullName}</span><span className="text-body-sm text-ink-2">{a.email ?? a.matricNumber ?? ""}</span></span> },
                { header: "University", cell: (a) => a.university.name },
                { header: "Kind", cell: (a) => (a.kind === "STUDENT" ? `Student${a.matricNumber ? ` · ${a.matricNumber}` : ""}` : "Staff") },
                { header: "Status", cell: (a) => a.status.toLowerCase().replace(/_/g, " ") },
              ]}
              rowAction={(a) => <StartSupportView account={a} />}
            />
          ) : (
            <p className="text-body text-ink-2">{`No account matches “${q}”. Try the email address or the matric number.`}</p>
          )
        ) : (
          <Banner tone="danger" title={found.error.message ?? "We could not search now. Try again."} />
        )
      ) : (
        <p className="text-body-sm text-ink-2">Type at least 2 letters to search every university.</p>
      )}
      <Card title="Support views">
        {!views.ok ? (
          <LoadFailed result={views} what="the support views" />
        ) : views.data.items.length ? (
          <>
            <DataTable
              caption="Support views"
              rows={views.data.items}
              rowKey={(v) => v.id}
              columns={[
                { header: "Account", cell: (v) => <span className="flex flex-col"><span className="text-label text-ink">{v.userName}</span><span className="text-body-sm text-ink-2">{v.university.name}</span></span> },
                { header: "Reason", cell: (v) => <span className="flex flex-col"><span className="text-body">{v.reason}</span><span className="font-mono text-body-sm text-ink-2">{v.ticket}</span></span> },
                { header: "When", cell: (v) => `${dayTimeLabel(v.startedAt)} – ${timeLabel(v.endedAt ?? v.expiresAt)} · ${v.startedBy}` },
                { header: "Status", cell: (v) => <Badge tone={(STATUS[v.status] ?? STATUS.ENDED)[0]}>{(STATUS[v.status] ?? STATUS.ENDED)[1]}</Badge> },
              ]}
              rowAction={(v) =>
                v.status === "ACTIVE" ? (
                  <Link href={`/support/${v.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                    Open<span className="sr-only"> {v.userName}</span>
                  </Link>
                ) : (
                  <Link href={`/audit?tenantId=${v.university.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                    Audit trail<span className="sr-only"> for {v.university.name}</span>
                  </Link>
                )
              }
            />
            <Pager page={page} size={views.data.size} total={views.data.total} href={(p) => `/support?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`} noun="views" />
          </>
        ) : (
          <p className="text-body text-ink-2">No support views yet. Each one you start is listed here with its reason and ticket.</p>
        )}
      </Card>
    </>
  );
}
