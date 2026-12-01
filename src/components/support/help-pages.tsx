import Link from "next/link";
import { apiGet, getSession } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { qs } from "@/lib/b7";
import type { RegMe } from "@/lib/types-b2";
import type { Article, ArticleSearch, Category, MyTickets, Ticket, TicketRow } from "@/lib/types-b9";
import { Card, LoadFailed } from "@/components/staff/load-state";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Pager, TextLink } from "@/components/ui/nav-bits";
import { Helpful, HelpSearch } from "./help-search";
import { MyTicket } from "./my-ticket";
import { RaiseTicket } from "./raise-ticket";
import { ClockLabel, TicketStatusBadge } from "./ticket-bits";

// The help centre and "my tickets", shared by the student portal (base "/help") and the staff web (base "/staff/help").

/** One ticket in a list: number, subject, status, clock. */
function TicketLine({ t, base }: { t: TicketRow; base: string }) {
  return (
    <Link href={`${base}/tickets/${t.id}`} className="flex items-start gap-3 p-4 hover:bg-subtle">
      <Icon name="support_agent" className="mt-0.5 text-brand" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-label-lg text-ink">
          {t.number} · {t.subject}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <TicketStatusBadge t={t} />
          <ClockLabel t={t} />
          <span className="text-body-sm text-ink-2">{t.updatedLabel ?? t.createdLabel}</span>
        </span>
      </span>
      <Icon name="chevron_right" className="text-icon-2" />
    </Link>
  );
}

function TicketList({ items, base, empty }: { items: TicketRow[]; base: string; empty: string }) {
  if (!items.length) return <p className="rounded-lg border border-line bg-surface p-4 text-body text-ink-2">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {items.map((t) => (
        <li key={t.id}>
          <TicketLine t={t} base={base} />
        </li>
      ))}
    </ul>
  );
}

/** H-01 / SH-01: search, articles, and "My tickets" (open ones first, with "See all tickets"). */
export async function HelpHome({ base, staff }: { base: string; staff?: boolean }) {
  const [articles, open] = await Promise.all([apiGet<ArticleSearch>("/support/help/articles?size=10").then(expectSession), apiGet<MyTickets>("/support/my/tickets?status=OPEN&size=3").then(expectSession)]);
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">Help</h1>
        <p className="text-body text-ink-2">{staff ? "Answers for staff, and your own tickets to the ODeL office" : "Search for an answer. If it is not here, raise a ticket and a person answers."}</p>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        {articles.ok ? <HelpSearch base={base} initial={articles.data.items} /> : <LoadFailed result={articles} what="the help articles" />}
        <Card title="My tickets" actions={<ButtonLink href={`${base}/tickets/new`} size="sm" leadingIcon="add">Raise a ticket</ButtonLink>}>
          {open.ok ? (
            <>
              <TicketList items={open.data.items} base={base} empty="No open tickets. Raise one when you need a person to help." />
              <TextLink href={`${base}/tickets`}>See all tickets{open.data.counts ? ` (${open.data.counts.open + open.data.counts.closed})` : ""}</TextLink>
            </>
          ) : (
            <p className="text-body text-ink-2">We could not load your tickets. Refresh the page to try again.</p>
          )}
        </Card>
      </div>
    </>
  );
}

/** H-03: one article and "Was this helpful?". */
export async function ArticleView({ id, base }: { id: string; base: string }) {
  const r = await apiGet<Article>(`/support/help/articles/${id}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the article" />;
  const a = r.data;
  return (
    <>
      <TextLink href={base}>← Help</TextLink>
      <article className="flex max-w-3xl flex-col gap-4 rounded-lg border border-line bg-surface p-5 sm:p-7">
        <p className="text-label text-ink-2">{[a.categoryLabel ?? a.category, a.updatedLabel ? `Updated ${a.updatedLabel}` : null].filter(Boolean).join(" · ")}</p>
        <h1 className="text-h2 text-ink">{a.title}</h1>
        <div className="text-body-lg whitespace-pre-wrap text-ink">{a.body}</div>
      </article>
      <div className="grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
        <Helpful article={a} />
        <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
          <p className="text-label-lg text-ink">Still stuck?</p>
          <p className="text-body text-ink-2">A person answers your ticket within 48 hours.</p>
          <div>
            <ButtonLink href={`${base}/tickets/new?subject=${encodeURIComponent(a.title)}`} size="sm" variant="secondary" leadingIcon="support_agent">
              Raise a ticket
            </ButtonLink>
          </div>
        </div>
      </div>
    </>
  );
}

/** H-06 / SH-01 my tickets: Open and Closed, as two groups (no chips, as the fixed design says). */
export async function MyTicketsPage({ base, page }: { base: string; page: number }) {
  const [open, closed] = await Promise.all([apiGet<MyTickets>("/support/my/tickets?status=OPEN&size=50").then(expectSession), apiGet<MyTickets>(`/support/my/tickets${qs({ status: "CLOSED", page, size: 20 })}`).then(expectSession)]);
  if (!open.ok) return <LoadFailed result={open} what="your tickets" />;
  return (
    <>
      <TextLink href={base}>← Help</TextLink>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <h1 className="min-w-0 flex-1 text-h2 text-ink">My tickets</h1>
        <ButtonLink href={`${base}/tickets/new`} leadingIcon="add">
          Raise a ticket
        </ButtonLink>
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-h4 text-ink">Open ({open.data.items.length})</h2>
        <TicketList items={open.data.items} base={base} empty="No open tickets." />
      </section>
      {closed.ok ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-h4 text-ink">Closed ({closed.data.total})</h2>
          <TicketList items={closed.data.items} base={base} empty="No closed tickets yet." />
          {closed.data.total > closed.data.size ? <Pager page={page} size={closed.data.size} total={closed.data.total} href={(p) => `${base}/tickets${qs({ page: p || null })}`} noun="closed tickets" /> : null}
        </section>
      ) : null}
    </>
  );
}

/** H-04 / SH-02 the form. A student may name one of her registered courses. */
export async function NewTicketPage({ base, subject, student }: { base: string; subject: string; student: boolean }) {
  const [cats, me, session] = await Promise.all([apiGet<{ items: Category[] }>("/support/categories").then(expectSession), student ? apiGet<RegMe>("/registration/me") : null, student ? null : getSession()]);
  if (!cats.ok) return <LoadFailed result={cats} what="the ticket form" />;
  const courses = me?.ok ? (me.data.registration?.courses ?? []).map((c) => ({ id: c.courseId, code: c.code, title: c.title })) : [];
  const centre = me?.ok ? me.data.student.centre?.name : null;
  // A student's ticket starts at her coordinator, a staff member's at the ODeL office, an ODeL admin's at the platform team.
  const role = session?.roles.find((r) => r.id === session.activeRoleId)?.role;
  let firstLine = "The ODeL office answers first. If it needs more, it moves up to the platform team.";
  if (student) firstLine = `${centre ? `Your coordinator at ${centre}` : "Your centre coordinator"} answers first. If it needs more, it moves up to the ODeL office and then the platform team.`;
  else if (role === "ODEL_ADMIN") firstLine = "The platform team answers first. Say what you have tried and which screen it is about.";
  return (
    <>
      <TextLink href={base}>← Help</TextLink>
      <h1 className="text-h2 text-ink">Raise a ticket</h1>
      <div className="max-w-2xl">
        <RaiseTicket
          base={base}
          categories={cats.data.items}
          courses={courses}
          defaultSubject={subject}
          firstLine={firstLine}
        />
      </div>
    </>
  );
}

/** H-07 / SH-03 one of my tickets. */
export async function MyTicketPage({ id, base }: { id: string; base: string }) {
  const r = await apiGet<Ticket>(`/support/my/tickets/${id}`).then(expectSession);
  return (
    <>
      <TextLink href={`${base}/tickets`}>← My tickets</TextLink>
      {r.ok ? <MyTicket key={r.data.id} initial={r.data} base={base} /> : <LoadFailed result={r} what="the ticket" />}
    </>
  );
}
