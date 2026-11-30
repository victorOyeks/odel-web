import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import type { Course } from "@/lib/types-b1";
import type { CentreProfile, InPersonSession, SessionList } from "@/lib/types-b7";
import { CentreHeader, CentreLoadFailed, CentreTabs, centreContext, withCentre } from "@/components/centre/context";
import { SessionForm } from "@/components/centre/sessions";
import { EmptyCard } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "In-person sessions" };

/** CD-05 in-person sessions (Upcoming / Earlier / All), CD-05b add, CD-05c edit or cancel, CD-05d the past register (from View). */
export default async function CentreSessions({ searchParams }: PageProps<"/staff/centre/sessions">) {
  const sp = await searchParams;
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const when = one(sp, "when") || "UPCOMING";
  const page = Number(one(sp, "page")) || 0;
  const [res, prof, courses] = await Promise.all([
    apiGet<SessionList>(`/centre/centres/${c.centre.id}/sessions${qs({ when, page, size: 25 })}`).then(expectSession),
    apiGet<CentreProfile>(`/centre/centres/${c.centre.id}/profile`),
    c.canWrite ? apiGet<{ items: Course[] }>("/academic/courses?size=200") : Promise.resolve(null),
  ]);
  if (!res.ok) return <CentreLoadFailed result={res} what="the in-person sessions" />;
  const d = res.data;
  const rooms = prof.ok ? prof.data.rooms.map((r) => ({ id: r.id, label: `${r.name} · ${r.seats} seats` })) : [];
  const courseOpts = courses?.ok ? courses.data.items.map((x) => ({ id: x.id, label: `${x.code} · ${x.title}` })) : [];
  const base = "/staff/centre/sessions";
  const href = (w: string, p = 0) => `${base}${qs({ ...(c.q ? { centre: c.centre.id } : {}), when: w === "UPCOMING" ? null : w, page: p || null })}`;
  const status = (s: InPersonSession) =>
    s.status === "CANCELLED" ? <Badge tone="danger">Cancelled</Badge>
    : s.saved ? <Badge tone="success">{s.savedLabel ?? "Saved"}</Badge>
    : s.checkIn.open ? <Badge tone="success">{`Check-in open · ${s.checkIn.checkedIn} of ${s.expected}`}</Badge>
    : s.when === "PAST" ? <Badge tone="warning">Register not saved</Badge>
    : s.when === "TODAY" ? <Badge tone="brand">Today</Badge>
    : <Badge tone="neutral">Upcoming</Badge>;
  return (
    <>
      <CentreHeader c={c} path={base} title={`In person at ${c.centre.name.replace(/ Study Centre$/, "") || "your centre"}`} subtitle="Tutorials, revision classes and paper-exam sittings at your centre" actions={c.canWrite ? <SessionForm centreId={c.centre.id} courses={courseOpts} rooms={rooms} label="Add a session" /> : null} />
      <CentreTabs c={c} active="sessions" />
      {one(sp, "done") ? <Banner tone="success" title={one(sp, "done")} /> : null}
      <ChipLinks label="Which sessions" active={when} chips={[{ key: "UPCOMING", label: "Upcoming", href: href("UPCOMING") }, { key: "PAST", label: "Earlier", href: href("PAST") }, { key: "ALL", label: "All", href: href("ALL") }]} />
      {d.items.length ? (
        <>
          <DataTable
            caption="In-person sessions"
            rows={d.items}
            rowKey={(s) => s.id}
            columns={[
              {
                header: "Session",
                cell: (s) => (
                  <span className="flex flex-col">
                    <Link href={withCentre(c, `${base}/${s.id}`)} className="font-semibold text-ink hover:underline">
                      {s.title}
                    </Link>
                    <span className="text-body-sm text-ink-2">{s.kind === "PAPER_EXAM" ? "Paper exam" : "Tutorial"}{s.facilitator ? ` · ${s.facilitator}` : ""}</span>
                  </span>
                ),
              },
              { header: "When", cell: (s) => s.label },
              { header: "Room", cell: (s) => s.room?.name ?? "No room yet" },
              { header: "Expected", cell: (s) => s.expected, numeric: true },
              { header: "Status", cell: (s) => (s.cancelReason ? <span className="flex flex-col gap-1">{status(s)}<span className="text-body-sm text-ink-2">{s.cancelReason}</span></span> : status(s)) },
            ]}
            rowAction={(s) =>
              s.status === "CANCELLED" ? null : s.when === "PAST" || s.saved || !c.canWrite ? (
                <Link href={withCentre(c, `${base}/${s.id}`)} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                  View<span className="sr-only"> {s.title}</span>
                </Link>
              ) : (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <Link href={withCentre(c, `${base}/${s.id}`)} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                    Register<span className="sr-only"> {s.title}</span>
                  </Link>
                  <Link href={withCentre(c, `${base}/${s.id}/check-in`)} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
                    Check-in QR<span className="sr-only"> {s.title}</span>
                  </Link>
                  <SessionForm centreId={c.centre.id} courses={courseOpts} rooms={rooms} session={s} label="Edit" variant="ghost" size="sm" />
                </span>
              )
            }
          />
          <Pager page={page} size={d.size} total={d.total} href={(p) => href(when, p)} noun="sessions" />
        </>
      ) : (
        <EmptyCard title={when === "PAST" ? "No earlier sessions" : "No sessions coming up"} icon="event">
          {c.canWrite ? "Add a tutorial, revision class or paper-exam sitting. The students on its list are told by email and in-app." : "The coordinator adds tutorials and paper-exam sittings here."}
        </EmptyCard>
      )}
    </>
  );
}
