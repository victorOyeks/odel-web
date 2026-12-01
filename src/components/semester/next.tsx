"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AppliedPromotion, CopyReview, NextForm, PromotionCounts, PromotionPreview, SemesterIn, StartResult } from "@/lib/types-b11";
import { count, timeLeft, webPath } from "@/lib/b11";
import { formatWhen } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/shell/page-header";
import { StatCard, StatGrid } from "@/components/staff-b2/bits";
import { Card } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, SearchBox } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager } from "@/components/ui/nav-bits";
import { TextField } from "@/components/ui/text-field";
import { BackToSessions } from "./close";
import { nextHref } from "./cycle";
import { FeeLine } from "./open";

export type Step = "dates" | "copy" | "promotion" | "confirm";
const STEPS: { key: Step; label: string }[] = [
  { key: "dates", label: "Dates" },
  { key: "copy", label: "Copy review" },
  { key: "promotion", label: "Promotion preview" },
  { key: "confirm", label: "Confirm" },
];

/** The wizard's header: the title, the four steps (done ones link back), and on phones "Step 2 of 4". */
export function WizardHead({ step, sessionId, title, subtitle }: { step: Step; sessionId: string | null; title: string; subtitle: string }) {
  const at = STEPS.findIndex((s) => s.key === step);
  return (
    <>
      <BackToSessions />
      <PageHeader title={title} subtitle={subtitle} />
      <nav aria-label="Steps" className="rounded-lg border border-line bg-surface px-4 py-3 sm:px-6">
        <p className="text-label text-ink sm:hidden">
          Step {at + 1} of {STEPS.length} · {STEPS[at].label}
        </p>
        <ol className="hidden items-center gap-2 sm:flex">
          {STEPS.map((s, i) => {
            const done = i < at;
            const reachable = i <= at || !!sessionId;
            const inner = (
              <>
                <span aria-hidden="true" className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-label-sm", done ? "bg-success-subtle text-success" : i === at ? "bg-brand text-white" : "bg-subtle text-ink-2")}>
                  {done ? <Icon name="check" size={20} /> : i + 1}
                </span>
                <span className={cn("text-label", i === at ? "text-ink" : "text-ink-2")}>{s.label}</span>
              </>
            );
            return (
              <li key={s.key} className="flex min-w-0 flex-1 items-center gap-2" aria-current={i === at ? "step" : undefined}>
                {reachable && i !== at && sessionId ? (
                  <Link href={nextHref(s.key, sessionId)} className="flex items-center gap-2 rounded-md hover:underline">
                    {inner}
                  </Link>
                ) : (
                  <span className="flex items-center gap-2">{inner}</span>
                )}
                {i < STEPS.length - 1 ? <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-line" /> : null}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}

function StepButtons({ back, next }: { back?: { href: string; label: string }; next?: React.ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
      {back ? (
        <ButtonLink href={back.href} variant="ghost" leadingIcon="arrow_back">
          {back.label}
        </ButtonLink>
      ) : (
        <span />
      )}
      {next}
    </div>
  );
}

// ---------------------------------------------------------------- 1 Dates

export function DatesStep({ form, canAct }: { form: NextForm; canAct: boolean }) {
  const router = useRouter();
  const src: SemesterIn[] = form.draft
    ? form.draft.semesters.map((x) => ({ number: x.number, startsOn: x.startsOn, endsOn: x.endsOn, registration: x.registration }))
    : form.suggestedSemesters;
  const a = src.find((x) => x.number === 1);
  const b = src.find((x) => x.number === 2);
  const [d, setD] = useState({
    name: form.draft?.name ?? form.suggestedName,
    s1Start: a?.startsOn ?? "",
    s1End: a?.endsOn ?? "",
    regOpen: a?.registration?.opensOn ?? "",
    regClose: a?.registration?.closesOn ?? "",
    regLate: a?.registration?.lateClosesOn ?? "",
    s2Start: b?.startsOn ?? "",
    s2End: b?.endsOn ?? "",
  });
  const act = useAction();
  const f = act.fields;
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) => setD((x) => ({ ...x, [k]: e.target.value }));
  const date = (label: string, k: keyof typeof d, field: string, hint?: string) => <TextField label={label} type="date" value={d[k]} onChange={set(k)} error={f[field]} hint={hint} disabled={!canAct} />;

  async function save() {
    const r = await act.run<NextForm>("save", "POST", "/academic/sessions/next", {
      name: d.name.trim(),
      semesters: [
        { number: 1, startsOn: d.s1Start || null, endsOn: d.s1End || null, registration: { opensOn: d.regOpen || null, closesOn: d.regClose || null, lateClosesOn: d.regLate || null } },
        { number: 2, startsOn: d.s2Start || null, endsOn: d.s2End || null },
      ],
    });
    if (r.ok && r.data.draft) router.push(nextHref("copy", r.data.draft.id));
  }

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (canAct) save();
      }}
    >
      {act.error && !Object.keys(f).length ? <Banner tone="danger" title="Not saved">{act.error.message}</Banner> : null}
      {act.error && Object.keys(f).length ? <Banner tone="danger" title="Check the highlighted details">{act.error.message}</Banner> : null}
      {!form.draft && canAct ? (
        <Banner tone="info" title="The dates are suggested: one year on from this session">
          Saving creates {d.name || "the next session"} as a draft and copies this session&apos;s staffing into it. Students see nothing until you start it.
        </Banner>
      ) : null}
      <Card title="Session">
        <TextField label="Session name" value={d.name} onChange={set("name")} error={f.name} placeholder="2027/2028" disabled={!canAct} className="sm:max-w-xs" />
      </Card>
      <Card title="1st semester">
        <div className="grid gap-3 sm:grid-cols-2">
          {date("Starts", "s1Start", "semesters[0].startsOn")}
          {date("Ends", "s1End", "semesters[0].endsOn")}
          {date("Registration opens", "regOpen", "semesters[0].registration.opensOn")}
          {date("Registration closes", "regClose", "semesters[0].registration.closesOn", "Late registration needs coordinator approval after this date.")}
          {date("Late registration closes (optional)", "regLate", "semesters[0].registration.lateClosesOn")}
        </div>
        <FeeLine label={form.fee?.amountLabel} note="The 1st semester's fee. It comes from the university's fee settings; ask the provider if it must change." />
      </Card>
      <Card title="2nd semester">
        <div className="grid gap-3 sm:grid-cols-2">
          {date("Starts", "s2Start", "semesters[1].startsOn")}
          {date("Ends", "s2End", "semesters[1].endsOn")}
        </div>
        <p className="text-body-sm text-ink-2">Its registration window is set when you open the 2nd semester, after the 1st one closes.</p>
      </Card>
      <StepButtons
        back={{ href: "/staff/academic-setup/sessions", label: "Sessions & semesters" }}
        next={
          canAct ? (
            <Button type="submit" trailingIcon="arrow_forward" loading={act.busy === "save"}>
              {form.draft ? "Save and continue" : "Save draft and continue"}
            </Button>
          ) : form.draft ? (
            <ButtonLink href={nextHref("copy", form.draft.id)} trailingIcon="arrow_forward">
              Copy review
            </ButtonLink>
          ) : undefined
        }
      />
    </form>
  );
}

// ---------------------------------------------------------------- 2 Copy review

export function CopyStep({ review }: { review: CopyReview }) {
  const sid = review.session.id;
  const fix = webPath(review.editPath) ?? `/staff/academic-setup/staffing?sessionId=${sid}`;
  const st = review.staffing;
  return (
    <>
      <StatGrid>
        <StatCard icon="menu_book" label="Courses carried over" value={review.courses.toLocaleString("en-NG")} sub="Course offerings run every session" />
        <StatCard icon="groups" label="Staff places copied" value={st.copied.toLocaleString("en-NG")} sub={`${count(st.skipped.length, "place")} skipped`} />
        <StatCard icon="warning" iconClass={review.needsAttentionCount ? "text-warning" : undefined} label="Needs attention" value={review.needsAttentionCount.toLocaleString("en-NG")} sub="Does not stop the start" />
      </StatGrid>
      {review.needsAttentionCount ? (
        <Card title={`Needs attention (${review.needsAttentionCount.toLocaleString("en-NG")})`}>
          <p className="text-body text-ink-2">These were empty in {review.from.name}, so nothing was copied. They do not stop the start, but students notice: fix them before {review.session.name} starts if you can.</p>
          <ul className="flex flex-col divide-y divide-line rounded-md border border-line">
            {review.needsAttention.map((n) => (
              <li key={`${n.kind}-${n.id}`} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-3 sm:px-4">
                <Icon name={n.kind === "COURSE" ? "menu_book" : "location_on"} className="hidden text-warning sm:block" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="text-label-lg text-ink">{n.label}</p>
                  <p className="text-body-sm text-ink-2">{n.issue}</p>
                </div>
                <ButtonLink href={n.kind === "CENTRE" ? `${fix}&tab=centres` : fix} size="sm" variant="secondary" className="w-full sm:w-auto" prefetch={false}>
                  Fix
                </ButtonLink>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Courses by level">
          <DataTable
            caption="Courses copied, by level and semester"
            rows={review.coursesByLevel}
            rowKey={(r) => `${r.level}-${r.semester}`}
            columns={[
              { header: "Level", cell: (r) => `${r.level}L` },
              { header: "Semester", cell: (r) => (r.semester === 1 ? "1st" : "2nd") },
              { header: "Courses", cell: (r) => r.courses.toLocaleString("en-NG"), numeric: true },
            ]}
          />
        </Card>
        <Card title="Staffing copied" actions={<ButtonLink href={fix} size="sm" variant="ghost" prefetch={false}>Edit staffing</ButtonLink>}>
          <dl className="grid grid-cols-2 gap-3">
            {[
              ["Lecturers", st.lecturers],
              ["Facilitators", st.facilitators],
              ["Exam officers", st.examOfficers],
              ["Coordinators", st.coordinators],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col rounded-md bg-subtle p-3">
                <dt className="text-body-sm text-ink-2">{k}</dt>
                <dd className="font-mono text-h4 text-ink tabular-nums">{Number(v).toLocaleString("en-NG")}</dd>
              </div>
            ))}
          </dl>
          {st.skipped.length ? (
            <div className="flex flex-col gap-1">
              <p className="text-label text-ink">Not copied</p>
              <ul className="flex flex-col gap-1 text-body-sm text-ink-2">
                {st.skipped.map((s, i) => (
                  <li key={i}>
                    {s.what} · {s.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      </div>
      <Card title="What stays as it is">
        <ul className="flex flex-col gap-2 text-body text-ink">
          <li className="flex items-start gap-2">
            <Icon name="grading" className="mt-0.5 text-icon-2" />
            {review.grading}
          </li>
          <li className="flex items-start gap-2">
            <Icon name="account_balance" className="mt-0.5 text-icon-2" />
            {review.roles}
          </li>
        </ul>
      </Card>
      <StepButtons
        back={{ href: nextHref("dates", sid), label: "Dates" }}
        next={
          <ButtonLink href={nextHref("promotion", sid)} trailingIcon="arrow_forward">
            Continue to promotion
          </ButtonLink>
        }
      />
    </>
  );
}

// ---------------------------------------------------------------- 3 Promotion preview

const OUTCOME = { GRADUATE: { label: "Graduates", tone: "success" as const }, STAY: { label: "Stays", tone: "warning" as const } };

export function PromotionStep({ p, q, undone = false }: { p: PromotionPreview; q: string; undone?: boolean }) {
  const sid = p.session.id;
  const href = (page: number) => `${nextHref("promotion", sid)}${q ? `&q=${encodeURIComponent(q)}` : ""}&page=${page}`;
  return (
    <>
      {p.applied?.status === "UNDONE" || undone ? (
        <Banner tone="info" title={p.applied?.undoneAt ? `The promotion was undone ${formatWhen(p.applied.undoneAt)}${p.applied.undoneByName ? ` by ${p.applied.undoneByName}` : ""}` : "The promotion was undone"}>
          Every student is back at the level they had. The numbers below are worked out again; confirm to apply the promotion again.
        </Banner>
      ) : null}
      <PromotionCards c={p.counts} />
      <Card title="By programme and level">
        <DataTable
          caption="Promotion by programme and level"
          rows={p.byProgramme}
          rowKey={(r) => `${r.programmeId}-${r.level}`}
          columns={[
            { header: "Programme", cell: (r) => r.programme },
            { header: "Level", cell: (r) => `${r.level}L` },
            { header: "Students", cell: (r) => r.students.toLocaleString("en-NG"), numeric: true },
            { header: "Move up", cell: (r) => (r.promoted ? `${r.promoted.toLocaleString("en-NG")} → ${r.toLevel}L` : "—"), numeric: true },
            { header: "Stay", cell: (r) => r.stayed.toLocaleString("en-NG"), numeric: true },
            { header: "Graduate", cell: (r) => r.graduating.toLocaleString("en-NG"), numeric: true },
          ]}
        />
      </Card>
      <Card title={`Exceptions (${p.exceptionsTotal.toLocaleString("en-NG")})`}>
        <p className="text-body text-ink-2">Everyone who does not simply move up a level: graduates first, then those who stay, with the reason.</p>
        <LiveSearchForm action="/staff/academic-setup/sessions/next" label="Search the exceptions" className="flex flex-col gap-2 md:flex-row md:items-center">
          <input type="hidden" name="step" value="promotion" />
          <input type="hidden" name="sessionId" value={sid} />
          <SearchBox defaultValue={q} placeholder="Name or matric number" label="Search the exceptions" />
        </LiveSearchForm>
        {p.exceptions.length ? (
          <DataTable
            caption="Students who stay or graduate"
            rows={p.exceptions}
            rowKey={(r) => r.studentId}
            columns={[
              { header: "Student", cell: (r) => <span className="flex flex-col"><span className="font-semibold">{r.fullName}</span><span className="font-mono text-body-sm text-ink-2">{r.matricNumber}</span></span> },
              { header: "Programme", cell: (r) => `${r.programme} · ${r.level}L` },
              { header: "Outcome", cell: (r) => <Badge tone={OUTCOME[r.outcome].tone}>{OUTCOME[r.outcome].label}</Badge> },
              { header: "Reason", cell: (r) => <span className="text-body-sm text-ink-2">{r.reason}</span> },
            ]}
          />
        ) : (
          <p className="rounded-md bg-subtle p-4 text-body text-ink-2">{q ? `No student matches “${q}”. Check the spelling or search by matric number.` : "Every student moves up a level."}</p>
        )}
        <Pager page={p.page} size={p.size} total={p.exceptionsTotal} href={href} noun={p.exceptionsTotal === 1 ? "student" : "students"} />
      </Card>
      <StepButtons
        back={{ href: nextHref("copy", sid), label: "Copy review" }}
        next={
          <ButtonLink href={nextHref("confirm", sid)} trailingIcon="arrow_forward">
            Continue to confirm
          </ButtonLink>
        }
      />
    </>
  );
}

function PromotionCards({ c }: { c: PromotionCounts }) {
  return (
    <StatGrid>
      <StatCard icon="groups" label="Students" value={c.students.toLocaleString("en-NG")} />
      <StatCard icon="arrow_upward" iconClass="text-success" label="Move up a level" value={c.promoted.toLocaleString("en-NG")} />
      <StatCard icon="pause_circle" iconClass="text-warning" label="Stay at their level" value={c.stayed.toLocaleString("en-NG")} />
      <StatCard icon="school" iconClass="text-brand" label="Graduate" value={c.graduating.toLocaleString("en-NG")} />
    </StatGrid>
  );
}

// ---------------------------------------------------------------- 4 Confirm

export function ConfirmStep({ sessionId, sessionName, fromName, counts, attention, canAct, canStart, reason }: { sessionId: string; sessionName: string; fromName: string; counts: PromotionCounts; attention: number; canAct: boolean; canStart: boolean; reason: string | null }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [asking, setAsking] = useState(false);
  const act = useAction();

  async function start() {
    const r = await act.run<StartResult>("start", "POST", `/academic/sessions/${sessionId}/start`, { confirm: true });
    if (r.ok) {
      setAsking(false);
      router.push(nextHref("done", sessionId));
      router.refresh();
    }
  }

  return (
    <>
      {!canStart && reason ? <Banner tone="warning" title="Not ready to start">{reason}</Banner> : null}
      <Card title={`When you start ${sessionName}`}>
        <ul className="flex flex-col gap-3 text-body text-ink">
          <li className="flex items-start gap-2">
            <Icon name="rocket_launch" className="mt-0.5 text-brand" />
            {sessionName} becomes the active session. {fromName} is archived: it stays readable but can no longer change.
          </li>
          <li className="flex items-start gap-2">
            <Icon name="arrow_upward" className="mt-0.5 text-success" />
            {count(counts.promoted, "student")} move up a level, {count(counts.stayed, "student")} stay at their level and {count(counts.graduating, "student")} graduate.
          </li>
          <li className="flex items-start gap-2">
            <Icon name="mail" className="mt-0.5 text-icon-2" />
            Every student is told by email and in the portal: their new level, why they stay, or congratulations.
          </li>
          <li className="flex items-start gap-2">
            <Icon name="undo" className="mt-0.5 text-icon-2" />
            If it was a mistake you can undo the promotion within 24 hours. After that, change single students in Students.
          </li>
          {attention ? (
            <li className="flex items-start gap-2">
              <Icon name="warning" className="mt-0.5 text-warning" />
              <span>
                {count(attention, "place")} still {attention === 1 ? "needs" : "need"} attention in the copy.{" "}
                <Link href={nextHref("copy", sessionId)} className="font-semibold text-brand underline-offset-4 hover:underline">
                  See the copy review
                </Link>
              </span>
            </li>
          ) : null}
        </ul>
        {canAct ? <Checkbox label="I have checked the dates, the copy and the promotion" checked={sure} onChange={(e) => setSure(e.target.checked)} /> : null}
        {act.error && !asking ? <Banner tone="danger" title="Not started">{act.error.message}</Banner> : null}
      </Card>
      <StepButtons
        back={{ href: nextHref("promotion", sessionId), label: "Promotion preview" }}
        next={
          canAct ? (
            <Button
              leadingIcon="rocket_launch"
              disabled={!canStart}
              onClick={() => {
                act.reset();
                if (!sure) return act.setError({ error: "confirm_needed", message: "Tick the box to say you have checked everything, then start." });
                setAsking(true);
              }}
            >
              Start {sessionName}
            </Button>
          ) : undefined
        }
      />
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        icon="rocket_launch"
        iconClassName="text-brand"
        title={`Start ${sessionName}?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button onClick={start} loading={act.busy === "start"}>
              Start the session
            </Button>
          </>
        }
      >
        <p>
          {fromName} is archived and {count(counts.students, "student")} {counts.students === 1 ? "is" : "are"} promoted, kept at their level or graduated. You can undo the promotion within 24 hours.
        </p>
        {act.error && asking ? (
          <p className="mt-3 text-danger" role="alert">
            {act.error.message}
          </p>
        ) : null}
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------- after the start: undo within 24 hours

export function DoneStep({ sessionId, sessionName, fromName, promotion, canAct }: { sessionId: string; sessionName: string; fromName: string; promotion: AppliedPromotion; canAct: boolean }) {
  const router = useRouter();
  const [p, setP] = useState(promotion);
  const [now, setNow] = useState(() => Date.now());
  const [asking, setAsking] = useState(false);
  const act = useAction();
  const left = p.status === "APPLIED" ? timeLeft(p.undoUntil, now) : null;
  const canUndo = p.status === "APPLIED" && p.canUndo && !!left;

  useEffect(() => {
    if (p.status !== "APPLIED") return;
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, [p.status]);

  async function undo() {
    const r = await act.run<AppliedPromotion>("undo", "POST", `/academic/promotions/${p.id}/undo`, { confirm: true });
    if (r.ok) {
      // the session stays active; the promotion is previewed afresh and can be applied again
      setAsking(false);
      router.push(`${nextHref("promotion", sessionId)}&undone=1`);
      router.refresh();
    } else if (r.error.error === "undo_expired") {
      setAsking(false);
      setP((x) => ({ ...x, canUndo: false }));
    }
  }

  return (
    <>
      <BackToSessions />
      <PageHeader title={p.status === "UNDONE" ? "The promotion is undone" : `${sessionName} has started`} subtitle={`${fromName} is archived and read-only. ${sessionName} is the active session.`} />
      {p.status === "UNDONE" ? (
        <Banner tone="info" title={`Undone ${formatWhen(p.undoneAt!)}${p.undoneByName ? ` by ${p.undoneByName}` : ""}`} action={canAct ? <Link href={nextHref("promotion", sessionId)} className="underline-offset-4 hover:underline">Preview and apply the promotion again</Link> : undefined}>
          Every student&apos;s level and status are back to what they were. {sessionName} stays active.
        </Banner>
      ) : (
        <Banner tone="success" title={`Promotion applied ${formatWhen(p.appliedAt)} by ${p.appliedByName}`}>
          Students have been told by email and in the portal.
        </Banner>
      )}
      <PromotionCards c={p.counts} />
      {p.status === "APPLIED" ? (
        <Card title="Undo the promotion">
          {canUndo ? (
            <>
              <p className="flex items-start gap-2 text-body text-ink">
                <Icon name="timer" className="mt-0.5 text-brand" />
                <span>
                  You can undo until <strong>{formatWhen(p.undoUntil)}</strong> · <span aria-live="polite">{left} left</span>.
                </span>
              </p>
              <p className="text-body-sm text-ink-2">Undo only if the promotion was applied by mistake: every student goes back to the level and status they had. {sessionName} stays active.</p>
              {canAct ? (
                <Button variant="secondary" leadingIcon="undo" className="w-full sm:w-fit" onClick={() => { act.reset(); setAsking(true); }}>
                  Undo the promotion
                </Button>
              ) : null}
            </>
          ) : (
            <p className="flex items-start gap-2 text-body text-ink-2">
              <Icon name="lock" className="mt-0.5 text-icon-2" />
              {act.error?.error === "undo_expired" ? act.error.message : `The 24 hours to undo ended ${formatWhen(p.undoUntil)}. Change single students' levels in Students instead.`}
            </p>
          )}
        </Card>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row">
        <ButtonLink href="/staff/academic-setup/sessions" variant="secondary">
          Back to sessions
        </ButtonLink>
      </div>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        icon="undo"
        title="Undo the promotion?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button variant="danger" onClick={undo} loading={act.busy === "undo"}>
              Undo the promotion
            </Button>
          </>
        }
      >
        <p>{count(p.counts.students, "student")} go back to the level and status they had before {sessionName} started. You can preview and apply it again afterwards.</p>
        {act.error ? (
          <p className="mt-3 text-danger" role="alert">
            {act.error.message}
          </p>
        ) : null}
      </Dialog>
    </>
  );
}
