import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { apiGet, getSession } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { openHref, pc } from "@/lib/b7";
import type { DirectorDashboard, ManagementOverview } from "@/lib/types-b7";
import { BarList, StatCard, StatGrid, WeekLines } from "@/components/b7/bits";
import { DownloadButton } from "@/components/b7/client-bits";
import { DashFailed, DashHeader, dashRole } from "@/components/b7/dash";
import { Card } from "@/components/staff/load-state";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Dashboard" };

/** DR-01 programme health (DR-01b week 1 of a new session) for the director and the ODeL office; MG-01 the read-only overview for management. */
export default async function DashboardPage() {
  const s = await getSession();
  if (s?.roles.find((r) => r.id === s.activeRoleId)?.role === "CENTRE_COORDINATOR") redirect("/staff/centre");
  const dr = await dashRole();
  if (!dr.ok) return dr.page;
  return dr.role === "MANAGEMENT" ? <Management /> : <Director canRefresh={dr.canRefresh} isDirector={dr.role === "ODEL_DIRECTOR"} />;
}

async function Director({ canRefresh, isDirector }: { canRefresh: boolean; isDirector: boolean }) {
  const res = await apiGet<DirectorDashboard>("/reporting/director/dashboard").then(expectSession);
  if (!res.ok) return <DashFailed result={res} what="the dashboard" />;
  const d = res.data;
  const title = "Programme health";
  const sub = `${d.semester?.label ?? ""}${d.semester?.week ? ` · week ${d.semester.week}` : ""} · ${d.centreCount} centres`;
  const actions = (
    <>
      <ButtonLink href="/staff/dashboard/programmes" variant="secondary" size="sm" leadingIcon="school">
        Programmes
      </ButtonLink>
      <ButtonLink href="/staff/dashboard/reports" variant="secondary" size="sm" leadingIcon="bar_chart">
        Reports
      </ButtonLink>
    </>
  );
  if (d.state === "NO_DATA")
    return (
      <>
        <DashHeader title={title} subtitle={sub} computedAt={d.computedAt} canRefresh={canRefresh} actions={actions} />
        <Card title="Week 1 of a new session">
          <p className="text-body text-ink-2">
            Nobody has registered yet, so there is no activity to show. {d.newSession?.registrationOpensOn ? `Registration runs ${d.newSession.registrationOpensOn} to ${d.newSession.registrationClosesOn}.` : ""} The numbers fill in as students pay and register.
          </p>
          {d.newSession?.items.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <caption className="sr-only">Students imported per centre</caption>
                <thead className="bg-subtle text-label-sm text-ink-2">
                  <tr>
                    {["Centre", "Imported", "Paid", "Registered"].map((h) => (
                      <th key={h} scope="col" className={`h-10 px-3 font-semibold ${h !== "Centre" ? "text-right" : ""}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.newSession.items.map((c) => (
                    <tr key={c.centreId} className="border-t border-line">
                      <th scope="row" className="h-10 px-3 font-normal">
                        <Link href={`/staff/dashboard/centres/${c.centreId}`} className="text-brand hover:underline">
                          {c.name}
                        </Link>
                      </th>
                      <td className="px-3 text-right font-mono">{c.imported.toLocaleString("en-NG")}</td>
                      <td className="px-3 text-right font-mono">{c.paid.toLocaleString("en-NG")}</td>
                      <td className="px-3 text-right font-mono">{c.registered.toLocaleString("en-NG")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <div>
            <ButtonLink href="/staff/dashboard/centres" variant="secondary">
              All centres
            </ButtonLink>
          </div>
        </Card>
      </>
    );
  const c = d.cards;
  return (
    <>
      <DashHeader title={title} subtitle={sub} computedAt={d.computedAt} canRefresh={canRefresh} actions={actions} />
      <StatGrid>
        <StatCard label="Students" icon="groups" value={(c?.students?.value ?? 0).toLocaleString("en-NG")} sub={c?.students?.changeLabel} href={openHref(c?.students?.open)} />
        <StatCard label="Fee paid" icon="payments" value={(c?.feePaid?.value ?? 0).toLocaleString("en-NG")} sub={c?.feePaid ? `${pc(c.feePaid.percent)} · ${c.feePaid.otherLabel ?? ""}` : undefined} href={openHref(c?.feePaid?.open)} />
        <StatCard label="Weekly active" icon="monitor_heart" value={pc(c?.weeklyActive?.percent)} sub={c?.weeklyActive?.changeLabel} href={openHref(c?.weeklyActive?.open)} />
        <StatCard label="Results waiting" icon="task_alt" value={c?.resultsWaiting?.label ?? "–"} sub={c?.resultsWaiting ? `${c.resultsWaiting.otherLabel ?? ""} · ${c.resultsWaiting.semesterLabel ?? ""}` : undefined} href="/staff/results" />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Weekly active by centre" actions={<TextLink href={openHref(d.activeByCentre?.open) ?? "/staff/dashboard/centres?sort=weeklyActive"}>All centres</TextLink>}>
          <p className="text-body-sm text-ink-2">{d.activeByCentre?.label}</p>
          <BarList caption="Weekly active by centre, lowest first" empty="No activity worked out yet." items={(d.activeByCentre?.items ?? []).map((x) => ({ key: x.centreId, label: x.name, value: x.percent, href: `/staff/dashboard/centres/${x.centreId}`, tone: x.percent < 50 ? "danger" : x.percent < 65 ? "warning" : "brand" }))} />
        </Card>
        <Card title="Weekly active · all centres">
          <WeekLines caption="Weekly active percentage by semester week" lines={[{ label: "All centres", points: d.trend?.points ?? [] }]} weeks={d.trend?.weeks ?? 12} />
        </Card>
        <Card title="Course readiness" actions={<TextLink href="/staff/dashboard/courses">See courses</TextLink>}>
          <ul className="flex flex-col divide-y divide-line">
            {[
              { label: "Content this week", v: d.readiness?.contentThisWeek, f: "CONTENT_THIS_WEEK", icon: "menu_book" as const },
              { label: "A live class this week", v: d.readiness?.liveThisWeek, f: "LIVE_THIS_WEEK", icon: "videocam" as const },
              { label: "No content for 2 weeks", v: d.readiness?.noContent2Weeks, f: "NO_CONTENT", icon: "warning" as const },
            ].map((r) => (
              <li key={r.f}>
                <Link href={`/staff/dashboard/courses?filter=${r.f}`} className="flex min-h-12 items-center gap-3 py-2 hover:bg-subtle">
                  <Icon name={r.icon} className={r.f === "NO_CONTENT" ? "text-warning" : "text-icon-2"} />
                  <span className="flex-1 text-body text-ink">{r.label}</span>
                  <span className="font-mono text-body-lg text-ink tabular-nums">
                    {r.v ?? 0} <span className="text-body-sm text-ink-2">of {d.readiness?.total ?? 0}</span>
                  </span>
                  <Icon name="chevron_right" className="text-icon-2" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card title={`Results in the approval chain${d.resultsChain?.semesterLabel ? ` · ${d.resultsChain.semesterLabel}` : ""}`} actions={<TextLink href="/staff/results">Results</TextLink>}>
          <ul className="flex flex-col divide-y divide-line">
            {(d.resultsChain?.steps ?? []).map((st) => (
              <li key={st.kind}>
                <Link href={st.kind === "DIRECTOR" ? "/staff/results" : "/staff/results/sheets"} className="flex min-h-12 items-center gap-3 py-2 hover:bg-subtle">
                  <span className="flex-1 text-body text-ink">{st.kind === "DIRECTOR" && isDirector ? "Waiting for you" : st.label}</span>
                  <span className="font-mono text-body-lg tabular-nums">
                    {st.count} <span className="text-body-sm text-ink-2">{st.unit}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Pass rate by centre · lowest 3" actions={<TextLink href={openHref(d.passRateLowest?.open) ?? "/staff/dashboard/centres?sort=passRate"}>See all</TextLink>}>
          <BarList caption="Pass rate by centre, lowest first" empty="No published results yet. Pass rates appear once a semester's results are published." items={(d.passRateLowest?.items ?? []).map((x) => ({ key: x.centreId, label: x.name, value: x.passRate, href: `/staff/dashboard/centres/${x.centreId}`, tone: x.passRate < 65 ? "warning" : "brand" }))} />
        </Card>
      </div>
    </>
  );
}

async function Management() {
  const res = await apiGet<ManagementOverview>("/reporting/management/overview").then(expectSession);
  if (!res.ok) return <DashFailed result={res} what="the overview" />;
  const d = res.data;
  const c = d.cards;
  const maxF = Math.max(1, ...d.byFaculty.map((f) => f.students));
  return (
    <>
      <DashHeader
        title="Overview"
        subtitle={`${d.semester?.label ?? d.sessionLabel ?? ""} · read only`}
        computedAt={d.computedAt}
        actions={
          <>
            <DownloadButton path="/reporting/management/overview.pdf" label="Download overview (PDF)" icon="picture_as_pdf" />
            <ButtonLink href="/staff/dashboard/reports" variant="secondary" size="sm" leadingIcon="bar_chart">
              Reports
            </ButtonLink>
          </>
        }
      />
      <StatGrid>
        <StatCard label="Students" icon="groups" value={(c.students?.value ?? 0).toLocaleString("en-NG")} sub={c.students?.changeLabel} href={openHref(c.students?.open)} />
        <StatCard label="Study centres" icon="location_on" value={c.centres?.value ?? 0} href={openHref(c.centres?.open)} />
        <StatCard label="Weekly active" icon="monitor_heart" value={pc(c.weeklyActive?.percent)} sub={c.weeklyActive?.targetLabel} href={openHref(c.weeklyActive?.open)} />
        <StatCard label="Pass rate" icon="task_alt" value={pc(c.passRate?.value)} sub={c.passRate?.semesterLabel} href={openHref(c.passRate?.open) ?? "/staff/dashboard/results"} />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Students by faculty" actions={<TextLink href="/staff/dashboard/programmes">Programmes</TextLink>}>
          <BarList caption="Students by faculty" unit="" max={maxF} items={d.byFaculty.map((f) => ({ key: f.facultyId, label: f.name, value: f.students, href: "/staff/dashboard/programmes" }))} />
        </Card>
        <Card title="Weekly active · all centres">
          <WeekLines caption="Weekly active percentage by semester week" lines={[{ label: "All centres", points: d.trend?.points ?? [] }]} weeks={d.trend?.weeks ?? 12} />
        </Card>
      </div>
      <Card title="Quality indicators">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">Quality indicators</caption>
            <thead className="bg-subtle text-label-sm text-ink-2">
              <tr>
                {["Indicator", "This session", "Last session", "Note"].map((h) => (
                  <th key={h} scope="col" className="h-10 px-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.indicators.map((i) => (
                <tr key={i.key} className="border-t border-line">
                  <th scope="row" className="px-3 py-2 font-normal text-ink">
                    {i.label}
                  </th>
                  <td className="px-3 font-semibold">{i.thisSession || "—"}</td>
                  <td className="px-3">{i.lastSession ?? "—"}</td>
                  <td className="px-3 text-body-sm text-ink-2">{i.note ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
