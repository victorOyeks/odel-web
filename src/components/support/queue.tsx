import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import type { MyCentre } from "@/lib/types-b7";
import type { Category, Queue } from "@/lib/types-b9";
import { StatCard, StatGrid } from "@/components/b7/bits";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";
import { ClockLabel, TicketStatusBadge } from "./ticket-bits";

type SP = Record<string, string | string[] | undefined>;

/**
 * TQ-01 centre queue, TQ-03 ODeL office queue, TQ-05 platform queue: status chips with counts, overdue and mine, filters
 * for level, centre and category, live search, oldest clock first. `platform` is the console (all universities).
 */
export async function TicketQueue({ sp, base, platform = false, role }: { sp: SP; base: string; platform?: boolean; role?: string }) {
  const status = one(sp, "status") || "ACTIVE";
  const params = {
    level: platform ? null : one(sp, "level") || null,
    status,
    centreId: one(sp, "centreId") || null,
    category: one(sp, "category") || null,
    q: one(sp, "q") || null,
    mine: one(sp, "mine") === "true" ? "true" : null,
    overdue: one(sp, "overdue") === "true" ? "true" : null,
  };
  const page = Number(one(sp, "page")) || 0;
  const api = platform ? "/support/platform/tickets" : "/support/tickets";
  const [res, cats, centres] = await Promise.all([
    apiGet<Queue>(`${api}${qs({ ...params, page, size: 25 })}`).then(expectSession),
    apiGet<{ items: Category[] }>("/support/categories"),
    platform ? null : apiGet<{ items: MyCentre[] }>("/centre/centres"),
  ]);
  const coordinator = role === "CENTRE_COORDINATOR";
  const title = platform ? "Platform tickets" : coordinator ? "Support tickets · your centre" : "Support tickets";
  const subtitle = platform ? "Tickets the ODeL offices moved up to the platform team, from every university" : coordinator ? "Tickets from your students. Each level has 48 hours to answer before it moves up." : "Tickets at every level. Each level has 48 hours to answer before it moves up.";
  if (!res.ok)
    return (
      <>
        <PageHeader title={title} subtitle={subtitle} />
        <LoadFailed result={res} what="the tickets" />
      </>
    );
  const d = res.data;
  const c = d.counts ?? {};
  const link = (over: Record<string, string | null>) => `${base}${qs({ ...params, ...over })}`;
  const statusChips = [
    { key: "ACTIVE", label: `Active (${(c.open ?? 0) + (c.waiting ?? 0) + (c.resolved ?? 0)})` },
    { key: "OPEN", label: `Open (${c.open ?? 0})` },
    { key: "WAITING", label: `Waiting for the person (${c.waiting ?? 0})` },
    { key: "RESOLVED", label: `Fixed, to confirm (${c.resolved ?? 0})` },
    { key: "CLOSED", label: `Closed (${c.closed ?? 0})` },
  ];
  const levelOptions = role === "ODEL_ADMIN" || role === "ODEL_DIRECTOR" || role === "MANAGEMENT";
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <StatGrid>
        <StatCard label="Open" icon="support_agent" value={c.open ?? 0} href={link({ status: "OPEN", overdue: null, mine: null })} />
        <StatCard label="Past 48 hours" icon="timer" value={c.overdue ?? 0} tone={c.overdue ? "danger" : "neutral"} href={link({ overdue: "true", status: "ACTIVE" })} />
        <StatCard label="Waiting for the person" icon="pause_circle" value={c.waiting ?? 0} href={link({ status: "WAITING", overdue: null })} />
        <StatCard label="Assigned to me" icon="person" value={c.mine ?? 0} href={link({ mine: "true", status: "ACTIVE", overdue: null })} />
      </StatGrid>
      <ChipLinks label="Ticket status" active={params.overdue ? "" : status} chips={statusChips.map((s) => ({ key: s.key, label: s.label, href: link({ status: s.key, overdue: null }) }))} />
      <div className="flex flex-wrap gap-2">
        <ChipLinks label="Past 48 hours" active={params.overdue ? "on" : ""} chips={[{ key: "on", label: `Past 48 hours (${c.overdue ?? 0})`, href: link({ overdue: params.overdue ? null : "true" }) }]} />
        <ChipLinks label="Mine" active={params.mine ? "on" : ""} chips={[{ key: "on", label: `Mine (${c.mine ?? 0})`, href: link({ mine: params.mine ? null : "true" }) }]} />
      </div>
      <LiveSearchForm action={base} label="Search tickets" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchBox defaultValue={params.q ?? ""} placeholder={platform ? "Search tickets, people, universities" : "Search number, subject or name"} label="Search tickets" />
        <input type="hidden" name="status" value={status} />
        {params.mine ? <input type="hidden" name="mine" value="true" /> : null}
        {params.overdue ? <input type="hidden" name="overdue" value="true" /> : null}
        {levelOptions ? (
          <FilterSelect label="Level" name="level" defaultValue={params.level ?? ""}>
            <option value="">ODeL office</option>
            <option value="COORDINATOR">Centres</option>
            <option value="PROVIDER">Platform team</option>
            <option value="ALL">All levels</option>
          </FilterSelect>
        ) : null}
        {centres?.ok && centres.data.items.length > 1 ? (
          <FilterSelect label="Centre" name="centreId" defaultValue={params.centreId ?? ""}>
            <option value="">All centres</option>
            {centres.data.items.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </FilterSelect>
        ) : null}
        {cats.ok ? (
          <FilterSelect label="About" name="category" defaultValue={params.category ?? ""}>
            <option value="">Everything</option>
            {cats.data.items.map((x) => (
              <option key={x.code} value={x.code}>
                {x.label}
              </option>
            ))}
          </FilterSelect>
        ) : null}
      </LiveSearchForm>
      {d.items.length ? (
        <>
          <DataTable
            caption="Tickets, oldest clock first"
            rows={d.items}
            rowKey={(t) => t.id}
            columns={[
              {
                header: "Ticket",
                cell: (t) => (
                  <Link href={`${base}/${t.id}`} className="flex flex-col hover:underline">
                    <span className="text-label text-ink">{t.number}</span>
                    <span className="text-body text-brand">{t.subject}</span>
                  </Link>
                ),
              },
              { header: "From", cell: (t) => <span className="flex flex-col"><span>{t.raisedBy?.name}</span><span className="text-body-sm text-ink-2">{t.raisedBy?.matricNumber ?? t.raisedBy?.role}</span></span> },
              platform ? { header: "University", cell: (t) => t.university?.name ?? "—" } : { header: "Centre", cell: (t) => t.centre?.name ?? "—" },
              { header: "About", cell: (t) => t.categoryLabel ?? t.category },
              ...(platform || coordinator ? [] : [{ header: "Level", cell: (t: Queue["items"][number]) => t.levelLabel ?? t.level }]),
              { header: "Status", cell: (t) => <TicketStatusBadge t={t} /> },
              { header: "Clock", cell: (t) => <ClockLabel t={t} /> },
              { header: "Assigned to", cell: (t) => t.assignedTo?.name ?? "—" },
            ]}
          />
          <Pager page={page} size={d.size} total={d.total} href={(p) => link({ page: p ? String(p) : null })} noun="tickets" />
        </>
      ) : (
        <EmptyCard title={params.q ? `No tickets match “${params.q}”` : "No tickets here"} icon="support_agent">
          {params.q || params.category || params.centreId || params.mine || params.overdue ? "Clear the search or a filter to see more." : status === "CLOSED" ? "Closed tickets appear here." : "Nothing is waiting. New tickets appear here and in the bell."}
        </EmptyCard>
      )}
    </>
  );
}
