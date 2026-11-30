import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { pc, studentsHref } from "@/lib/b7";
import type { CentreOverview, CoordinatorDashboard, InPersonSession } from "@/lib/types-b7";
import { CentreHeader, CentreLoadFailed, CentreTabs, centreContext, withCentre } from "@/components/centre/context";
import { MessageStudents } from "@/components/centre/message";
import { StatCard, StatGrid } from "@/components/b7/bits";
import { Updated } from "@/components/b7/client-bits";
import { Card } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Centre dashboard" };

/** CD-01 centre dashboard (CD-01b before the students are imported): cards that open their lists, today's sessions, inactive students, computers. */
export default async function CentreDashboard({ searchParams }: PageProps<"/staff/centre">) {
  const sp = await searchParams;
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const cid = c.centre.id;
  const [ov, rep] = await Promise.all([apiGet<CentreOverview>(`/centre/centres/${cid}/overview`).then(expectSession), apiGet<CoordinatorDashboard>(`/reporting/coordinator/dashboard?centreId=${cid}`)]);
  if (!ov.ok) return <CentreLoadFailed result={ov} what="your centre's dashboard" />;
  const d = ov.data;
  const r = rep.ok ? rep.data : null;
  const fresh = r?.computedAt ?? d.activity.computedAt;
  const newSession = d.state === "NO_STUDENTS";
  const notPaid = d.cards.students.count - d.cards.feePaid.count;
  const notReg = d.cards.students.count - d.cards.registered.count;
  return (
    <>
      <CentreHeader c={c} path="/staff/centre" title={d.centre.name} subtitle={<span className="flex flex-wrap items-center gap-x-3 gap-y-1">{d.semester?.label ?? ""}{fresh ? <Updated computedAt={fresh} /> : null}</span>} />
      <CentreTabs c={c} active="dashboard" />
      {d.changeRequest?.status === "PENDING" ? (
        <Banner tone="info" title={d.changeRequest.banner ?? "A change to your centre's profile is waiting for the ODeL office"} action={<TextLink href={withCentre(c, "/staff/centre/profile")}>See the request</TextLink>} />
      ) : null}
      {!d.activity.available ? <Banner tone="warning" title="Activity is being worked out. Try again soon.">Students, fees and registrations are up to date; who was active is not shown yet.</Banner> : null}

      {newSession ? (
        <Card title="A new session is starting">
          <p className="text-body text-ink-2">Your students appear here once the ODeL office imports them. This is what comes next:</p>
          <ul className="flex flex-col gap-2">
            {(d.checklist ?? []).map((i) => (
              <li key={i.key} className="flex items-center gap-3 text-body-lg">
                <Icon name={i.done ? "check_circle" : "radio_button_unchecked"} size={24} className={i.done ? "text-success" : "text-icon-2"} />
                <span className={i.done ? "text-ink" : "text-ink-2"}>{i.label}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={withCentre(c, "/staff/centre/computers")} variant="secondary" leadingIcon="computer">
              Check your rooms and computers
            </ButtonLink>
            <ButtonLink href={withCentre(c, "/staff/centre/profile")} variant="ghost">
              Centre profile
            </ButtonLink>
          </div>
        </Card>
      ) : null}

      <StatGrid>
        <StatCard label="Students" icon="groups" value={d.cards.students.count.toLocaleString("en-NG")} sub={r?.cards?.students?.changeLabel || undefined} href={studentsHref(cid, d.cards.students.filter)} />
        <StatCard label="Fee paid" icon="payments" value={d.cards.feePaid.count.toLocaleString("en-NG")} sub={notPaid ? `${notPaid} not paid` : "Everyone has paid"} subHref={notPaid ? studentsHref(cid, { fee: "NOT_PAID" }) : null} href={studentsHref(cid, d.cards.feePaid.filter)} />
        <StatCard label="Registered" icon="how_to_reg" value={d.cards.registered.count.toLocaleString("en-NG")} sub={notReg ? `${notReg} not registered` : "Everyone has registered"} subHref={notReg ? studentsHref(cid, { registration: "NOT_REGISTERED" }) : null} href={studentsHref(cid, d.cards.registered.filter)} />
        <StatCard label="Active this week" icon="monitor_heart" value={pc(d.cards.active.percent)} sub={r?.cards?.activeThisWeek?.changeLabel || (newSession ? "No activity yet" : undefined)} href={studentsHref(cid, d.cards.active.filter)} />
      </StatGrid>

      {!newSession ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <section className={`flex flex-col gap-3 rounded-lg border-2 bg-surface p-4 sm:flex-row sm:items-center sm:p-5 ${d.cards.inactive.count ? "border-warning" : "border-line"}`}>
              <span className={`flex size-12 shrink-0 items-center justify-center rounded-full ${d.cards.inactive.count ? "bg-warning-subtle text-warning" : "bg-success-subtle text-success"}`}>
                <Icon name={d.cards.inactive.count ? "person_off" : "check_circle"} size={24} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Link href={studentsHref(cid, d.cards.inactive.filter)} className="text-h4 text-ink hover:underline">
                  {d.cards.inactive.label}
                </Link>
                <span className="text-body text-ink-2">{r?.inactive?.hint ?? "No activity for 14 days"} · worked out every night</span>
              </div>
              {d.cards.inactive.count ? (
                <div className="flex flex-wrap items-center gap-2">
                  <ButtonLink href={studentsHref(cid, d.cards.inactive.filter)} variant="secondary" size="sm">
                    See the list
                  </ButtonLink>
                  {c.canWrite ? <MessageStudents centreId={cid} to={{ filter: d.cards.inactive.filter }} audience={`${d.cards.inactive.count} students · inactive 14+ days`} label={`Message these ${d.cards.inactive.count}`} size="sm" defaultSubject={`We miss you at ${d.centre.name.replace(/ Study Centre$/, "")}`} /> : null}
                </div>
              ) : null}
            </section>

            <Card title="Today and this week" actions={<TextLink href={withCentre(c, "/staff/centre/sessions")}>See all</TextLink>}>
              {d.today.length + d.thisWeek.length ? (
                <ul className="flex flex-col divide-y divide-line">
                  {[...d.today, ...d.thisWeek].map((s) => (
                    <SessionRow key={s.id} s={s} c={c} />
                  ))}
                </ul>
              ) : (
                <p className="text-body text-ink-2">No tutorials or paper exams in the next 7 days. {c.canWrite ? "Add one from In-person sessions." : ""}</p>
              )}
            </Card>
          </div>
          <div className="flex flex-col gap-4">
            <Card title="Computers" actions={<TextLink href={withCentre(c, "/staff/centre/computers")}>Rooms and computers</TextLink>}>
              <p className="font-mono text-h3 text-ink tabular-nums">
                {d.computers.working} <span className="font-sans text-body text-ink-2">of {d.computers.total} working</span>
              </p>
              {d.computers.outOfService.length ? (
                <Link href={withCentre(c, "/staff/centre/computers")} className="flex items-start gap-2 text-body text-warning-ink hover:underline">
                  <Icon name="warning" size={20} />
                  <span>
                    {d.computers.label} · {d.computers.outOfService.map((o) => `${o.room} ${o.seat}`).join(", ")}
                  </span>
                </Link>
              ) : (
                <p className="text-body text-success-ink">All computers working.</p>
              )}
            </Card>
            <Card title="Live classes this week" actions={<TextLink href="/staff/live-classes">Live classes</TextLink>}>
              {r?.liveClassesThisWeek?.length ? (
                <ul className="flex flex-col gap-2">
                  {r.liveClassesThisWeek.map((l) => (
                    <li key={l.classId} className="flex items-center justify-between gap-3 text-body">
                      <span className="font-semibold text-ink">{l.courseCode}</span>
                      <span className="text-ink-2">
                        {l.label} · {l.students} from your centre
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body text-ink-2">No live classes for your students this week.</p>
              )}
            </Card>
            <Card title="Also for you">
              <ul className="flex flex-col gap-1">
                <li>
                  <TextLink href="/staff/registration/requests">Approvals · late registrations and course changes</TextLink>
                </li>
                <li>
                  <TextLink href="/staff/exam-seats">Exam seats at your centre</TextLink>
                </li>
                <li>
                  <TextLink href={withCentre(c, "/staff/centre/payments")}>Payments at your centre</TextLink>
                </li>
              </ul>
            </Card>
          </div>
        </div>
      ) : null}
    </>
  );
}

function SessionRow({ s, c }: { s: InPersonSession; c: Parameters<typeof withCentre>[0] }) {
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link href={withCentre(c, `/staff/centre/sessions/${s.id}`)} className="text-label-lg text-ink hover:underline">
          {s.title}
        </Link>
        <span className="text-body text-ink-2">
          {s.label} · {s.room?.name ?? "No room"} · {s.expected} expected
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {s.when === "TODAY" ? <Badge tone="brand">Today</Badge> : null}
        {s.checkIn.open ? <Badge tone="success">{`Check-in open · ${s.checkIn.checkedIn} in`}</Badge> : null}
        {s.saved ? <Badge tone="success">{s.savedLabel ?? "Saved"}</Badge> : null}
      </div>
    </li>
  );
}
