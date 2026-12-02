import type { ReactNode } from "react";
import type { AcademicSession, Semester } from "@/lib/types-b1";
import { semesterChip } from "@/lib/b11";
import { formatDate, formatWhen } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

const BASE = "/staff/academic-setup/sessions";
export const closeHref = (semesterId: string) => `${BASE}/semesters/${semesterId}/close`;
export const openHref = (semesterId: string) => `${BASE}/semesters/${semesterId}/open`;
export const nextHref = (step?: string, sessionId?: string) => `${BASE}/next${step ? `?step=${step}${sessionId ? `&sessionId=${sessionId}` : ""}` : ""}`;

const range = (s: Semester) => (s.startsOn && s.endsOn ? `${formatDate(s.startsOn)} – ${formatDate(s.endsOn)}` : "Dates not set");

/** "Closed on Thu 12 Mar 2027 by Dr Ronke Afolabi" */
export function closedLine(s: Pick<Semester, "closedAt" | "closedByName">) {
  if (!s.closedAt) return null;
  return `Closed ${formatWhen(s.closedAt, true).replace(/,.*$/, "")}${s.closedByName ? ` by ${s.closedByName}` : ""}`;
}

/**
 * The active session's year as three steps: close the 1st semester, open and close the 2nd, start the next session. Each step
 * shows where it stands and the one thing to do next. Management sees the same steps with "View" links and no actions.
 */
export function SemesterCycle({ session, draft, canAct }: { session: AcademicSession; draft: AcademicSession | null; canAct: boolean }) {
  const first = session.semesters.find((x) => x.number === 1);
  const second = session.semesters.find((x) => x.number === 2);
  if (!first || !second) return null;
  const firstClosed = first.status === "CLOSED";
  const secondClosed = second.status === "CLOSED";
  const secondOpened = second.opened ?? !!second.registration;

  return (
    <section aria-labelledby="cycle" className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="cycle" className="min-w-0 flex-1 text-h4 text-ink">
          {session.name} · this session
        </h2>
        <Badge tone="success">Active</Badge>
      </div>
      <ol className="grid gap-3 lg:grid-cols-3">
        <Step n={1} title="1st semester" done={firstClosed} chip={semesterChip(session.status, first)} lines={[range(first), closedLine(first)]}>
          {firstClosed ? (
            <ButtonLink href={closeHref(first.id)} variant="ghost" size="sm">
              See what the close did
            </ButtonLink>
          ) : canAct ? (
            <ButtonLink href={closeHref(first.id)} size="sm" leadingIcon="lock">
              Close semester
            </ButtonLink>
          ) : (
            <ButtonLink href={closeHref(first.id)} variant="ghost" size="sm">
              View the checklist
            </ButtonLink>
          )}
        </Step>
        <Step
          n={2}
          title="2nd semester"
          done={secondClosed}
          chip={semesterChip(session.status, second)}
          lines={[range(second), closedLine(second), !firstClosed ? "Opens after the 1st semester closes." : !secondOpened && !secondClosed ? "Registration is not open yet." : null]}
        >
          {secondClosed ? (
            <ButtonLink href={closeHref(second.id)} variant="ghost" size="sm">
              See what the close did
            </ButtonLink>
          ) : !firstClosed ? null : canAct ? (
            secondOpened ? (
              <>
                <ButtonLink href={openHref(second.id)} variant="secondary" size="sm">
                  Change dates
                </ButtonLink>
                <ButtonLink href={closeHref(second.id)} size="sm" leadingIcon="lock">
                  Close semester
                </ButtonLink>
              </>
            ) : (
              <ButtonLink href={openHref(second.id)} size="sm" leadingIcon="lock_open">
                Open 2nd semester
              </ButtonLink>
            )
          ) : (
            <>
              <ButtonLink href={openHref(second.id)} variant="ghost" size="sm">
                View dates
              </ButtonLink>
              {secondOpened ? (
                <ButtonLink href={closeHref(second.id)} variant="ghost" size="sm">
                  View the checklist
                </ButtonLink>
              ) : null}
            </>
          )}
        </Step>
        <Step
          n={3}
          title="Next session"
          done={false}
          chip={draft ? { label: "Draft", tone: "neutral" } : null}
          lines={[!secondClosed ? "Starts after the 2nd semester closes." : draft ? `${draft.name} is saved as a draft. Students see nothing until you start it.` : "Set the dates, check what is copied and preview who moves up."]}
        >
          {secondClosed ? (
            <ButtonLink href={draft ? nextHref("copy", draft.id) : nextHref()} size="sm" variant={canAct ? "primary" : "ghost"} leadingIcon={canAct ? "rocket_launch" : undefined}>
              {canAct ? (draft ? `Continue with ${draft.name}` : "Start the next session") : "View"}
            </ButtonLink>
          ) : null}
        </Step>
      </ol>
    </section>
  );
}

function Step({ n, title, done, chip, lines, children }: { n: number; title: string; done: boolean; chip: { label: string; tone: Parameters<typeof Badge>[0]["tone"] } | null; lines: (string | null)[]; children?: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 rounded-md border border-line p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-label", done ? "bg-success-subtle text-success" : "bg-subtle text-ink-2")}>
          {done ? <Icon name="check" /> : n}
        </span>
        <p className="min-w-0 flex-1 text-label-lg text-ink">{title}</p>
        {chip ? <Badge tone={chip.tone}>{chip.label}</Badge> : null}
      </div>
      <div className="flex flex-col gap-0.5 text-body-sm text-ink-2">
        {lines.filter(Boolean).map((l) => (
          <p key={l}>{l}</p>
        ))}
      </div>
      {children ? <div className="mt-auto flex flex-wrap gap-2">{children}</div> : null}
    </li>
  );
}
