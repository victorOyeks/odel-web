import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { nameOf } from "@/lib/b7";
import { dayTimeLabel, ISSUE_TONE } from "@/lib/b10";
import type { IssueDetail } from "@/lib/types-b10";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/staff/load-state";
import { CentreLoadFailed } from "@/components/centre/context";
import { Facts } from "@/components/b7/bits";
import { UpdateIssue } from "@/components/b10/issues";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Centre issue" };

const STATUS: Record<string, string> = { OPEN: "Open", ASSIGNED: "Assigned", RESOLVED: "Resolved" };

/** CT-03b one issue with its history; CT-03c / CT-05b add an update (the office's reply). */
export default async function IssuePage({ params, searchParams }: PageProps<"/staff/issues/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const r = await apiGet<IssueDetail>(`/centre/issues/${encodeURIComponent(id)}`).then(expectSession);
  if (!r.ok) return <CentreLoadFailed result={r} what="the issue" />;
  const d = r.data;
  const x = d.issue;
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href="/staff/issues">← Centre issues</TextLink>
        <PageHeader
          title={x.title}
          subtitle={`${x.centre.name}${nameOf(x.room) ? ` · ${nameOf(x.room)}` : ""} · ${x.typeLabel}`}
          actions={
            <span className="flex flex-wrap items-center gap-2">
              <Badge tone={ISSUE_TONE[x.status] ?? "neutral"}>{x.statusLabel}</Badge>
              {d.canUpdate ? <UpdateIssue d={d} /> : null}
            </span>
          }
        />
      </div>
      {sp.logged ? <Banner tone="success" title={`Issue logged${x.affectsExams ? " · the exams unit is told" : ""}`} /> : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <Card title="History">
          <ol className="flex flex-col gap-4">
            {d.history.map((h, i) => (
              <li key={i} className="flex flex-col gap-1 border-l-2 border-line pl-3">
                <span className="text-body-sm text-ink-2">{`${dayTimeLabel(h.at)} · ${h.by}${h.byRole ? ` (${h.byRole})` : ""}`}</span>
                {h.statusTo ? <span className="text-label text-ink">{h.statusFrom ? `${STATUS[h.statusFrom] ?? h.statusFrom} → ${STATUS[h.statusTo] ?? h.statusTo}` : `Logged · ${STATUS[h.statusTo] ?? h.statusTo}`}{h.assignedTo ? ` · ${h.assignedTo}` : ""}</span> : null}
                {h.note ? <span className="text-body text-ink">{h.note}</span> : null}
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Details">
          <Facts
            items={[
              { label: "What is happening", value: d.description || "–" },
              { label: "Affects exams", value: x.affectsExams ? "Yes · the exams unit is told" : "No" },
              { label: "Who is fixing it", value: x.assignedTo ?? "Nobody named yet" },
              { label: "Logged", value: `${dayTimeLabel(x.createdAt)}${x.loggedBy ? ` by ${x.loggedBy}` : ""}` },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
