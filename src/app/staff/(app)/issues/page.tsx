import type { Metadata } from "next";
import Link from "next/link";
import { apiGet, getSession } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs, nameOf } from "@/lib/b7";
import { dayTimeLabel, ISSUE_TONE } from "@/lib/b10";
import type { CentreProfile, MyCentre } from "@/lib/types-b7";
import type { IssueList } from "@/lib/types-b10";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { CentreLoadFailed } from "@/components/centre/context";
import { StatCard, StatGrid } from "@/components/b7/bits";
import { LogIssue } from "@/components/b10/issues";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Centre issues" };

const CHIPS = [
  ["ACTIVE", "Open or assigned"],
  ["OPEN", "Open"],
  ["ASSIGNED", "Assigned"],
  ["RESOLVED", "Resolved"],
  ["ALL", "All"],
] as const;

/** CT-03 a centre's issues log (the coordinator) · CT-05 every centre's issues (the ODeL office, the director, exam officers). */
export default async function IssuesPage({ searchParams }: PageProps<"/staff/issues">) {
  const sp = await searchParams;
  const session = await getSession();
  const role = session?.roles.find((r) => r.id === session.activeRoleId)?.role;
  const status = CHIPS.some(([k]) => k === one(sp, "status")) ? one(sp, "status") : "ACTIVE";
  const centreId = one(sp, "centre");
  const exams = one(sp, "exams") === "1";
  const q = one(sp, "q");
  const page = Number(one(sp, "page")) || 0;
  const [r, centres] = await Promise.all([
    apiGet<IssueList>(`/centre/issues${qs({ centreId, status, affectsExams: exams ? "true" : null, q, page, size: 25 })}`).then(expectSession),
    apiGet<{ items: MyCentre[] }>("/centre/centres"),
  ]);
  const myCentres = centres.ok ? centres.data.items : [];
  const coordinator = role === "CENTRE_COORDINATOR";
  const canLog = coordinator || role === "ODEL_ADMIN";
  const logAt = canLog ? myCentres.find((c) => c.id === centreId) ?? (myCentres.length === 1 ? myCentres[0] : null) : null;
  const prof = logAt ? await apiGet<CentreProfile>(`/centre/centres/${logAt.id}/profile`) : null;
  const header = (
    <PageHeader
      title={coordinator && myCentres.length === 1 ? `Centre issues · ${myCentres[0].name}` : "Centre issues"}
      subtitle={coordinator ? "Power, internet, equipment and security problems at your centre, and who is fixing them." : "Every centre's issues: what is open, who is fixing it, and what affects exams."}
      actions={logAt ? <LogIssue centre={{ id: logAt.id, name: logAt.name }} rooms={prof?.ok ? prof.data.rooms.map((x) => ({ id: x.id, name: x.name })) : []} /> : null}
    />
  );
  if (!r.ok)
    return (
      <>
        {header}
        {r.status === 403 ? <CentreLoadFailed result={r} what="the centre issues" /> : <LoadFailed result={r} what="the centre issues" />}
      </>
    );
  const d = r.data;
  const href = (s: string, p = 0) => `/staff/issues${qs({ centre: centreId, status: s === "ACTIVE" ? null : s, exams: exams ? "1" : null, q, page: p || null })}`;
  return (
    <>
      {header}
      <StatGrid cols={3}>
        <StatCard label="Open" value={d.counts.OPEN ?? 0} sub="nobody named yet" icon="warning" tone={d.counts.OPEN ? "danger" : "neutral"} href={href("OPEN")} />
        <StatCard label="Assigned" value={d.counts.ASSIGNED ?? 0} sub="someone is fixing it" icon="construction" href={href("ASSIGNED")} />
        <StatCard label="Resolved" value={d.counts.RESOLVED ?? 0} sub="fixed, kept with their history" icon="check_circle" href={href("RESOLVED")} />
      </StatGrid>
      <LiveSearchForm action="/staff/issues" label="Search centre issues" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {myCentres.length > 1 ? (
          <FilterSelect label="Centre" name="centre" defaultValue={centreId}>
            <option value="">All my centres</option>
            {myCentres.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </FilterSelect>
        ) : null}
        <FilterSelect label="Affects exams" name="exams" defaultValue={exams ? "1" : ""}>
          <option value="">Any issue</option>
          <option value="1">Affects exams</option>
        </FilterSelect>
        {status !== "ACTIVE" ? <input type="hidden" name="status" value={status} /> : null}
        <SearchBox placeholder="Title, note or who is fixing it" label="Search issues" defaultValue={q} />
      </LiveSearchForm>
      <ChipLinks label="Which issues" active={status} chips={CHIPS.map(([k, label]) => ({ key: k, label, href: href(k) }))} />
      {d.items.length ? (
        <>
          <DataTable
            caption="Centre issues"
            rows={d.items}
            rowKey={(x) => x.id}
            columns={[
              {
                header: "Issue",
                cell: (x) => (
                  <span className="flex flex-col">
                    <Link href={`/staff/issues/${x.id}`} className="font-semibold text-ink hover:underline">
                      {x.title}
                    </Link>
                    <span className="text-body-sm text-ink-2">{`${x.centre.name}${nameOf(x.room) ? ` · ${nameOf(x.room)}` : ""}`}</span>
                  </span>
                ),
              },
              { header: "Kind", cell: (x) => x.typeLabel },
              { header: "Logged", cell: (x) => `${dayTimeLabel(x.createdAt)}${x.loggedBy ? ` · ${x.loggedBy}` : ""}` },
              { header: "Affects", cell: (x) => (x.affectsExams ? <Badge tone="danger">Exams</Badge> : <span className="text-ink-2">–</span>) },
              { header: "Status", cell: (x) => <span className="flex flex-col gap-1"><Badge tone={ISSUE_TONE[x.status] ?? "neutral"}>{x.statusLabel}</Badge>{x.assignedTo ? <span className="text-body-sm text-ink-2">{x.assignedTo}</span> : null}</span> },
            ]}
            rowAction={(x) => (
              <Link href={`/staff/issues/${x.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                Open<span className="sr-only"> {x.title}</span>
              </Link>
            )}
          />
          <Pager page={page} size={d.size} total={d.total} href={(p) => href(status, p)} noun="issues" />
        </>
      ) : (
        <EmptyCard title={q ? "No issue matches" : status === "ACTIVE" ? "Nothing open" : "No issues here"} icon="check_circle">
          {q ? "Try other words." : status === "ACTIVE" ? (canLog ? "No open issues. Log one when something goes wrong: power, internet, equipment or security." : "No centre has an open issue.") : "Choose another chip to see other issues."}
        </EmptyCard>
      )}
    </>
  );
}
