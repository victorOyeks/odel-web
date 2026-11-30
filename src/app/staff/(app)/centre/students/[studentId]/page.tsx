import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { FEE_TONE, MARK_LABEL, MARK_TONE, pc } from "@/lib/b7";
import type { CentreStudentRecord } from "@/lib/types-b7";
import { CentreLoadFailed, centreContext, withCentre } from "@/components/centre/context";
import { MessageStudents } from "@/components/centre/message";
import { AddNote } from "@/components/centre/notes";
import { Facts, StatCard, StatGrid } from "@/components/b7/bits";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Student record" };

/** CD-03 a student's record at the centre: registration, fee (paid or not), activity, tutorials, notes (CD-03b); CD-08b message her. */
export default async function CentreStudentRecordPage({ params, searchParams }: PageProps<"/staff/centre/students/[studentId]">) {
  const [{ studentId }, sp] = await Promise.all([params, searchParams]);
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const res = await apiGet<CentreStudentRecord>(`/centre/centres/${c.centre.id}/students/${studentId}`).then(expectSession);
  if (!res.ok) return <CentreLoadFailed result={res} what="this student's record" />;
  const d = res.data;
  const s = d.student;
  return (
    <>
      <TextLink href={withCentre(c, "/staff/centre/students")}>← Students</TextLink>
      <PageHeader
        title={s.fullName}
        subtitle={`${s.matricNumber} · ${s.programme.name} · ${s.levelLabel} · ${s.centre.name}`}
        actions={
          c.canWrite ? (
            <div className="flex flex-wrap items-start gap-2">
              <MessageStudents centreId={c.centre.id} to={{ studentIds: [s.id] }} audience={`${s.fullName} · ${s.matricNumber}`} label={`Message ${s.fullName.split(" ")[0]}`} size="sm" />
              <AddNote centreId={c.centre.id} studentId={s.id} name={s.fullName} />
            </div>
          ) : null
        }
      />
      <StatGrid>
        <StatCard label="Registration" icon="how_to_reg" value={d.registration.registered ? `${d.registration.courses.length} courses` : "Not registered"} sub={d.registration.registered ? `${d.registration.units ?? 0} units · ${d.registration.semesterLabel ?? ""}` : "Not registered this semester"} />
        <StatCard label="Fee" icon="payments" value={d.fee.status === "PAID" ? "Paid" : d.fee.status === "CONFIRMING" ? "Confirming" : "Not paid"} sub={d.fee.status === "PAID" ? [d.fee.label.replace(/^Paid · /, ""), d.fee.reference].filter(Boolean).join(" · ") : undefined} tone={d.fee.status === "PAID" ? "neutral" : "warning"} />
        <StatCard label="Last active" icon="schedule" value={d.activity.lastActiveLabel ?? "—"} sub={d.activity.inactive ? `Inactive · ${d.activity.daysInactive} days` : "Active"} tone={d.activity.inactive ? "warning" : "neutral"} />
        <StatCard label="Attendance" icon="fact_check" value={pc(d.activity.attendancePercent)} sub="Tutorials and live classes" />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Registered courses">
          {d.registration.courses.length ? (
            <ul className="flex flex-col divide-y divide-line">
              {d.registration.courses.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 py-2 text-body">
                  <span>
                    <span className="font-mono font-semibold text-ink">{x.code}</span> <span className="text-ink-2">{x.title}</span>
                  </span>
                  <span className="text-ink-2">{x.units} units</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body text-ink-2">No courses registered this semester.</p>
          )}
          {d.registration.slipNumber ? <p className="text-body-sm text-ink-2">Slip {d.registration.slipNumber}</p> : null}
        </Card>
        <Card title={`Tutorials · ${d.tutorials.attended} of ${d.tutorials.held} attended`}>
          {d.tutorials.items.length ? (
            <ul className="flex flex-col divide-y divide-line">
              {d.tutorials.items.map((t) => (
                <li key={t.sessionId} className="flex items-center justify-between gap-3 py-2 text-body">
                  <TextLink href={withCentre(c, `/staff/centre/sessions/${t.sessionId}`)}>{t.label}</TextLink>
                  {t.mark ? <Badge tone={MARK_TONE[t.mark]}>{MARK_LABEL[t.mark]}</Badge> : <span className="text-ink-2">Not marked</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body text-ink-2">She is not on the list for any tutorial yet.</p>
          )}
        </Card>
      </div>
      <Card title="Contact">
        <Facts items={[{ label: "Email", value: s.email ?? "No email address" }, { label: "Fee", value: <Badge tone={FEE_TONE[d.fee.status] ?? "neutral"}>{d.fee.label}</Badge> }]} />
      </Card>
      <Card title={`Notes${d.notes.length ? ` (${d.notes.length})` : ""}`}>
        {d.notes.length ? (
          <ul className="flex flex-col gap-3">
            {d.notes.map((n) => (
              <li key={n.id} className="rounded-md bg-subtle p-3">
                <p className="text-body text-ink whitespace-pre-wrap">{n.body}</p>
                <p className="mt-1 text-body-sm text-ink-2">
                  {n.by} · {n.atLabel}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body text-ink-2">No notes yet.</p>
        )}
      </Card>
    </>
  );
}
