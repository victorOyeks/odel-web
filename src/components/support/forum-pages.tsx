import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import type { ConductRow, Forum, Paged, ReportedPost, ThreadPage } from "@/lib/types-b9";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Icon } from "@/components/ui/icon";
import { Pager, TabLinks, TextLink } from "@/components/ui/nav-bits";
import { ReportsQueue, ThreadView } from "./forum-actions";
import { ForumThreads } from "./forum-threads";

type SP = Record<string, string | string[] | undefined>;

// Course forums for the student portal (base "/forum") and the staff web (base "/staff/forum").

/** F-01 course switcher / FM-00 "Switch course": the forums this person can open. */
export async function ForumList({ base, staff }: { base: string; staff?: boolean }) {
  const res = await apiGet<Paged<Forum>>("/support/forums?size=100").then(expectSession);
  return (
    <>
      <PageHeader title="Course forums" subtitle={staff ? "The forums of the courses you teach, facilitate or oversee" : "Ask and answer questions with your coursemates, facilitators and lecturers"} />
      {!res.ok ? (
        <LoadFailed result={res} what="your forums" />
      ) : res.data.items.length ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {res.data.items.map((f) => (
            <li key={f.id}>
              <Link href={`${base}/${f.id}`} className="flex h-full flex-col gap-2 rounded-lg border border-line bg-surface p-4 hover:border-brand">
                <span className="flex items-center gap-2">
                  <Icon name="forum" className="text-brand" />
                  <span className="text-label-lg text-ink">{f.course.code}</span>
                  {f.myRole === "MODERATOR" ? <Badge tone="brand">You moderate</Badge> : null}
                </span>
                <span className="text-body text-ink-2">{f.course.title}</span>
                <span className="text-body-sm text-ink-2">
                  {f.counts.threads} thread{f.counts.threads === 1 ? "" : "s"} · {f.counts.unanswered} unanswered
                  {f.counts.reported ? ` · ${f.counts.reported} reported` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyCard title="No course forums yet" icon="forum">
          {staff ? "Forums appear for the courses you are named on in Staffing this session." : "Each course you register for has a forum. Register your courses to see them here."}
        </EmptyCard>
      )}
    </>
  );
}

/** One forum's page: its threads (and, for moderators, a Reported posts tab). */
export async function ForumPage({ forumId, sp, base }: { forumId: string; sp: SP; base: string }) {
  const res = await apiGet<Forum>(`/support/forums/${forumId}`).then(expectSession);
  if (!res.ok)
    return (
      <>
        <TextLink href={base}>← Course forums</TextLink>
        <LoadFailed result={res} what="the forum" />
      </>
    );
  const f = res.data;
  return (
    <>
      <TextLink href={base}>← Course forums</TextLink>
      <PageHeader title={`${f.course.code} forum`} subtitle={f.course.title} />
      {f.myRole === "MODERATOR" && base.startsWith("/staff") ? <ForumTabs f={f} base={base} active="threads" /> : null}
      <ForumThreads forum={f} sp={sp} here={`${base}/${f.id}`} threadBase={`${base}/threads`} />
    </>
  );
}

function ForumTabs({ f, base, active }: { f: Forum; base: string; active: string }) {
  return (
    <TabLinks
      label="Forum"
      active={active}
      tabs={[
        { key: "threads", label: "Threads", href: `${base}/${f.id}` },
        { key: "reports", label: `Reported posts${f.counts.reported ? ` (${f.counts.reported})` : ""}`, href: `${base}/${f.id}/reports` },
      ]}
    />
  );
}

/** F-02 / FM-03 one thread. */
export async function ThreadPageView({ threadId, base, posted }: { threadId: string; base: string; posted: boolean }) {
  const res = await apiGet<ThreadPage>(`/support/forums/threads/${threadId}?size=100`).then(expectSession);
  if (!res.ok)
    return (
      <>
        <TextLink href={base}>← Course forums</TextLink>
        <LoadFailed result={res} what="the thread" />
      </>
    );
  const forumId = res.data.thread.forumId;
  const forum = forumId ? await apiGet<Forum>(`/support/forums/${forumId}`) : null;
  const myRole = forum?.ok ? forum.data.myRole : "MEMBER";
  const forumHref = forumId ? `${base}/${forumId}` : base;
  return (
    <>
      <TextLink href={forumHref}>← {forum?.ok ? `${forum.data.course.code} forum` : "Forum"}</TextLink>
      <ThreadView key={res.data.thread.id} initial={res.data} myRole={myRole} forumHref={forumHref} posted={posted} />
    </>
  );
}

/** FM-01 reported posts of one forum: waiting, and dealt with. */
export async function ReportsPage({ forumId, sp, base, readOnly }: { forumId: string; sp: SP; base: string; readOnly: boolean }) {
  const done = one(sp, "status") === "DONE";
  const [f, res] = await Promise.all([apiGet<Forum>(`/support/forums/${forumId}`).then(expectSession), apiGet<Paged<ReportedPost>>(`/support/forums/${forumId}/reports${qs({ status: done ? "DONE" : "OPEN", size: 50 })}`).then(expectSession)]);
  if (!f.ok) return <LoadFailed result={f} what="the forum" />;
  return (
    <>
      <TextLink href={base}>← Course forums</TextLink>
      <PageHeader title={`${f.data.course.code} forum`} subtitle="Posts students reported. Hide what breaks the rules; dismiss reports that were wrong." />
      <ForumTabs f={f.data} base={base} active="reports" />
      <TabLinks
        label="Reports"
        active={done ? "done" : "open"}
        tabs={[
          { key: "open", label: "Waiting", href: `${base}/${forumId}/reports` },
          { key: "done", label: "Dealt with", href: `${base}/${forumId}/reports?status=DONE` },
        ]}
      />
      {res.ok ? <ReportsQueue items={res.data.items} done={done} readOnly={readOnly} threadBase={`${base}/threads`} /> : <LoadFailed result={res} what="the reported posts" />}
    </>
  );
}

/** FM-04 forum conduct reports for the ODeL office: hides and warnings of the last 30 days. */
export async function ConductPage({ sp }: { sp: SP }) {
  const page = Number(one(sp, "page")) || 0;
  const res = await apiGet<Paged<ConductRow>>(`/support/forums/conduct${qs({ page, size: 25 })}`).then(expectSession);
  return (
    <>
      <TextLink href="/staff/forum">← Course forums</TextLink>
      <PageHeader title="Forum conduct" subtitle="Posts moderators hid and authors they warned in the last 30 days" />
      {!res.ok ? (
        <LoadFailed result={res} what="the conduct reports" />
      ) : res.data.items.length ? (
        <>
          <DataTable
            caption="Forum conduct, newest first"
            rows={res.data.items}
            rowKey={(r) => `${r.postId}-${r.action}-${r.at}`}
            columns={[
              { header: "Student", cell: (r) => r.student.name },
              { header: "Course", cell: (r) => r.courseCode ?? "—" },
              { header: "Post", cell: (r) => r.excerpt ?? "—" },
              { header: "What happened", cell: (r) => <Badge tone={r.action === "HIDDEN" ? "warning" : "danger"}>{r.action === "HIDDEN" ? "Post hidden" : "Warned"}</Badge> },
              { header: "Reason", cell: (r) => r.reason ?? "—" },
              { header: "By", cell: (r) => [r.by, r.atLabel].filter(Boolean).join(" · ") },
              { header: "This month", cell: (r) => (r.timesThisMonth > 1 ? <span className="font-semibold text-danger">{r.timesThisMonth} times</span> : "Once") },
            ]}
          />
          <Pager page={page} size={res.data.size} total={res.data.total} href={(p) => `/staff/forum/conduct${qs({ page: p || null })}`} noun="actions" />
        </>
      ) : (
        <EmptyCard title="Nothing in the last 30 days" icon="forum">
          Hidden posts and warnings from every course forum appear here.
        </EmptyCard>
      )}
      <div>
        <ButtonLink href="/staff/forum" variant="secondary">
          Open a course forum
        </ButtonLink>
      </div>
    </>
  );
}
