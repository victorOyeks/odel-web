"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CheckItem, CloseCheck, CloseEffects, CloseResult } from "@/lib/types-b11";
import { count, webPath } from "@/lib/b11";
import { api } from "@/lib/api/client";
import { formatDate } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/shell/page-header";
import { StatCard, StatGrid } from "@/components/staff-b2/bits";
import { Card } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { SkeletonCard } from "@/components/ui/skeleton";
import { closedLine, nextHref, openHref } from "./cycle";

export function BackToSessions() {
  return (
    <Link href="/staff/academic-setup/sessions" className="inline-flex min-h-12 w-fit items-center gap-1 font-semibold text-brand md:min-h-0">
      <Icon name="arrow_back" /> Sessions & semesters
    </Link>
  );
}

const STATE = {
  BLOCKING: { icon: "error" as const, colour: "text-danger", badge: "danger" as const, label: "Must be done" },
  WARNING: { icon: "warning" as const, colour: "text-warning", badge: "warning" as const, label: "Worth a look" },
  DONE: { icon: "check_circle" as const, colour: "text-success", badge: "success" as const, label: "Done" },
};

/**
 * The director's close page: 1 the checklist (blocking first), 2 what closing will do (the preview), 3 close with a confirm that
 * names the semester. A closed semester shows what its close did and the next step. Management reads it with no buttons.
 */
export function CloseSemesterView({ check, canAct, justClosed, secondSemesterId }: { check: CloseCheck; canAct: boolean; justClosed: boolean; secondSemesterId: string | null }) {
  const router = useRouter();
  const sem = check.semester;
  const closed = sem.status === "CLOSED";
  const [preview, setPreview] = useState<CloseResult | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [asking, setAsking] = useState(false);
  const [sure, setSure] = useState(false);
  const act = useAction();

  // The preview (and, once closed, what the close did) comes from POST …/close?preview=true: nothing changes.
  useEffect(() => {
    let live = true;
    api<CloseResult>("POST", `/academic/semesters/${sem.id}/close?preview=true`).then((r) => {
      if (!live) return;
      if (r.ok) setPreview(r.data);
      else setPreviewFailed(true);
    });
    return () => {
      live = false;
    };
  }, [sem.id, sem.status, check.blocking]);

  function recheck() {
    startRefresh(() => router.refresh());
  }

  async function close() {
    if (!sure) return act.setError({ error: "confirm_needed", message: "Tick the box to confirm, then close the semester." });
    const r = await act.run<CloseResult>("close", "POST", `/academic/semesters/${sem.id}/close`, { confirm: true });
    if (r.ok) {
      setAsking(false);
      router.replace(`/staff/academic-setup/sessions/semesters/${sem.id}/close?done=1`);
      router.refresh();
    } else if (r.status === 409) {
      // not ready any more (someone reopened a request, a sheet was returned): show the checklist as it is now
      recheck();
    }
  }

  if (closed) {
    return (
      <>
        <BackToSessions />
        <PageHeader title={sem.label} subtitle={`${formatDate(sem.startsOn)} – ${formatDate(sem.endsOn)} · ${closedLine(sem) ?? "Closed"}`} actions={<Badge tone="neutral">Closed</Badge>} />
        {justClosed ? (
          <Banner tone="success" title={`${sem.label} is closed`}>
            Registrations are frozen and course content is a read-only archive. Students and staff have been told by email and in the portal.
          </Banner>
        ) : (
          <Banner tone="info" title="This semester is already closed">
            {preview?.message ?? `${sem.label} was closed${sem.closedByName ? ` by ${sem.closedByName}` : ""}. Nothing more needs doing here.`}
          </Banner>
        )}
        <Card title="What the close did">{preview?.effects ? <EffectsView e={preview.effects} past /> : previewFailed ? <p className="text-body text-ink-2">We could not load the summary just now. Refresh the page to try again.</p> : <SkeletonCard />}</Card>
        {canAct ? <NextStep number={sem.number} secondSemesterId={secondSemesterId} /> : null}
      </>
    );
  }

  const groups = (["BLOCKING", "WARNING", "DONE"] as const).map((state) => ({ state, items: check.items.filter((i) => i.state === state) }));
  const blocking = check.blocking;
  const effects = preview?.effects ?? null;

  return (
    <>
      <BackToSessions />
      <PageHeader
        title={`Close ${sem.label}`}
        subtitle={`${formatDate(sem.startsOn)} – ${formatDate(sem.endsOn)}. Closing freezes registrations, keeps course content as a read-only archive for the students who took it, and works out carry-overs, probation and graduation.`}
      />
      {!canAct ? <Banner tone="info" title="You can view this page but not change it">The ODeL director closes the semester. Management sees the checklist and what closing will do.</Banner> : null}
      <StatGrid>
        <StatCard icon="error" iconClass={blocking ? "text-danger" : undefined} label="Must be done" value={blocking} sub={blocking ? "These stop the close" : "Nothing stops the close"} />
        <StatCard icon="warning" iconClass={check.warnings ? "text-warning" : undefined} label="Worth a look" value={check.warnings} sub="These do not stop the close" />
        <StatCard icon="check_circle" iconClass="text-success" label="Done" value={check.items.filter((i) => i.state === "DONE").length} sub={`of ${count(check.items.length, "check")}`} />
      </StatGrid>

      <Card
        title="1 · Checklist"
        actions={
          <Button variant="secondary" size="sm" leadingIcon="refresh" onClick={recheck} loading={refreshing}>
            Check again
          </Button>
        }
      >
        {groups
          .filter((g) => g.items.length)
          .map((g) => (
            <section key={g.state} aria-label={STATE[g.state].label} className="flex flex-col gap-2">
              <h3 className="text-overline text-ink-3 uppercase">
                {g.state === "BLOCKING" ? "Must be done before closing" : g.state === "WARNING" ? "Worth a look · these do not stop the close" : "Done"}
              </h3>
              <ul className="flex flex-col divide-y divide-line rounded-md border border-line">
                {g.items.map((i) => (
                  <CheckRow key={i.key} item={i} />
                ))}
              </ul>
            </section>
          ))}
      </Card>

      <Card title="2 · What closing will do">
        {effects ? (
          <>
            {blocking ? <p className="text-body-sm text-ink-2">If it closed today. The numbers are worked out again when you close.</p> : null}
            <EffectsView e={effects} past={false} />
          </>
        ) : previewFailed ? (
          <p className="text-body text-ink-2">We could not work out what closing will do just now. Press Check again in a minute.</p>
        ) : (
          <SkeletonCard />
        )}
      </Card>

      {canAct ? (
        <Card title="3 · Close the semester">
          {blocking ? (
            <p className="flex items-start gap-2 text-body text-ink-2">
              <Icon name="lock" className="mt-0.5 text-icon-2" />
              Finish {blocking === 1 ? "the item" : `the ${blocking} items`} under Must be done first, then press Check again.
            </p>
          ) : (
            <p className="text-body text-ink-2">Everything that must be done is done. Closing cannot be undone, so check the numbers above first.</p>
          )}
          <Button
            variant="danger"
            leadingIcon="lock"
            className="w-full disabled:cursor-not-allowed disabled:opacity-40 sm:w-fit"
            disabled={!!blocking}
            onClick={() => {
              act.reset();
              setSure(false);
              setAsking(true);
            }}
          >
            Close {sem.label}
          </Button>
        </Card>
      ) : null}

      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        icon="lock"
        iconClassName="text-danger"
        title={`Close ${sem.label}?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={close} loading={act.busy === "close"}>
              Close the semester
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-left">
          <p>Registrations freeze, course content becomes a read-only archive{effects && effects.liveClassesCancelled + effects.tutorialsCancelled ? `, ${count(effects.liveClassesCancelled + effects.tutorialsCancelled, "class", "classes")} after today ${effects.liveClassesCancelled + effects.tutorialsCancelled === 1 ? "is" : "are"} cancelled` : ""} and carry-overs are set for next semester.{effects ? ` ${count(effects.studentsTold, "student")} and ${count(effects.staffTold, "staff member", "staff")} are told.` : ""}</p>
          <Checkbox label="I understand that closing cannot be undone" checked={sure} onChange={(e) => setSure(e.target.checked)} />
          {act.error ? (
            <p className="text-danger" role="alert">
              {act.error.message}
            </p>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}

function CheckRow({ item }: { item: CheckItem }) {
  const st = STATE[item.state];
  const href = webPath(item.link);
  const more = item.count - item.list.length;
  return (
    <li className="flex items-start gap-3 px-3 py-3 sm:px-4">
      <Icon name={st.icon} className={cn("mt-0.5 shrink-0", st.colour)} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="flex flex-wrap items-center gap-2 text-label-lg text-ink">
              {item.title}
              {item.state !== "DONE" && item.count ? <Badge tone={st.badge}>{item.count.toLocaleString("en-NG")}</Badge> : null}
            </p>
            <p className="text-body text-ink-2">{item.message}</p>
          </div>
          {href && item.state !== "DONE" ? (
            <ButtonLink href={href} size="sm" variant={item.state === "BLOCKING" ? "primary" : "secondary"} className="w-full shrink-0 sm:w-auto" prefetch={false}>
              {item.state === "BLOCKING" ? "Fix this" : "Open"}
            </ButtonLink>
          ) : null}
        </div>
        {item.list.length ? (
          <details className="text-body">
            <summary className="min-h-12 cursor-pointer py-2 font-semibold text-brand md:min-h-0 md:py-1">Show the list ({item.list.length.toLocaleString("en-NG")})</summary>
            <ul className="mt-1 flex flex-col divide-y divide-line rounded-md bg-subtle">
              {item.list.map((x, i) => (
                <li key={`${x.id ?? ""}${i}`} className="flex flex-col px-3 py-2 sm:flex-row sm:justify-between sm:gap-3">
                  <span className="text-ink">{x.label}</span>
                  {x.detail ? <span className="text-body-sm text-ink-2">{x.detail}</span> : null}
                </li>
              ))}
            </ul>
            {more > 0 ? <p className="pt-2 text-body-sm text-ink-2">Showing the first {item.list.length}. Open the page to see all {item.count.toLocaleString("en-NG")}.</p> : null}
          </details>
        ) : null}
      </div>
    </li>
  );
}

/** The effects as summary cards and plain sentences; `past` once the close has run. */
export function EffectsView({ e, past }: { e: CloseEffects; past: boolean }) {
  const cancelled = e.liveClassesCancelled + e.tutorialsCancelled;
  const will = (now: string, then: string) => (past ? then : now);
  return (
    <div className="flex flex-col gap-4">
      <StatGrid>
        <StatCard icon="replay" label="Carry-overs" value={e.carryOverStudents.toLocaleString("en-NG")} sub={`${count(e.carryOverStudents, "student")} · ${count(e.carryOverCourses, "course")}`} />
        <StatCard icon="flag" label="On probation" value={e.probation.toLocaleString("en-NG")} sub={`${e.advisedToWithdraw.toLocaleString("en-NG")} advised to withdraw`} />
        <StatCard icon="school" label="Eligible to graduate" value={e.eligibleToGraduate.toLocaleString("en-NG")} sub={will("Graduate when the next session starts", "Graduate when the next session starts")} />
        <StatCard icon="event" label="Classes cancelled" value={cancelled.toLocaleString("en-NG")} sub={`${e.liveClassesCancelled.toLocaleString("en-NG")} live · ${count(e.tutorialsCancelled, "tutorial")}`} />
        <StatCard icon="mail" label="Students told" value={e.studentsTold.toLocaleString("en-NG")} sub={`and ${count(e.staffTold, "staff member", "staff")}`} />
      </StatGrid>
      <ul className="flex flex-col gap-2 text-body text-ink">
        <li className="flex items-start gap-2">
          <Icon name="lock" className="mt-0.5 text-icon-2" />
          {count(e.registrationsFrozen, "registration")} {will(e.registrationsFrozen === 1 ? "is frozen" : "are frozen", e.registrationsFrozen === 1 ? "were frozen" : "were frozen")}: no more adds, drops or late requests.
        </li>
        <li className="flex items-start gap-2">
          <Icon name="menu_book" className="mt-0.5 text-icon-2" />
          {count(e.coursesArchived, "course")} {will("become", "became")} a read-only archive. The students who took them keep reading them.
        </li>
        <li className="flex items-start gap-2">
          <Icon name="event" className="mt-0.5 text-icon-2" />
          {cancelled ? `${count(e.liveClassesCancelled, "live class", "live classes")} and ${count(e.tutorialsCancelled, "tutorial")} planned after the close ${will("are cancelled; students are told", "were cancelled; students were told")}.` : `No class is planned after the close.`}
        </li>
        <li className="flex items-start gap-2">
          <Icon name="replay" className="mt-0.5 text-icon-2" />
          {count(e.carryOverStudents, "student")} {will("get", "got")} carry-overs for failed courses and open Incomplete grades. They are ticked and locked when the student registers for a semester the course runs in.
        </li>
        <li className="flex items-start gap-2">
          <Icon name="mail" className="mt-0.5 text-icon-2" />
          {count(e.studentsTold, "student")} and {count(e.staffTold, "staff member", "staff")} {will("are told", "were told")} by email and in the portal.
        </li>
      </ul>
    </div>
  );
}

function NextStep({ number, secondSemesterId }: { number: number; secondSemesterId: string | null }) {
  return (
    <Card title="Next step">
      {number === 1 && secondSemesterId ? (
        <>
          <p className="text-body text-ink-2">Open the 2nd semester: set its dates and registration window. Students who failed a course find it ticked and locked when they register for a semester it runs in.</p>
          <ButtonLink href={openHref(secondSemesterId)} className="w-full sm:w-fit" leadingIcon="lock_open">
            Open the 2nd semester
          </ButtonLink>
        </>
      ) : (
        <>
          <p className="text-body text-ink-2">Start the next session: set its dates, check what is copied from this one and preview who moves up a level.</p>
          <ButtonLink href={nextHref()} className="w-full sm:w-fit" leadingIcon="rocket_launch">
            Start the next session
          </ButtonLink>
        </>
      )}
    </Card>
  );
}
