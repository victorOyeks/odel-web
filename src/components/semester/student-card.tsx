import Link from "next/link";
import type { SemesterSummary } from "@/lib/types-b11";
import { gp } from "@/lib/b6";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

/**
 * Home (B11): "Semester closed" with GPA / CGPA, standing, carry-overs and the next registration date and fee; for a graduate the
 * "Congratulations" card with her statement. Nothing until a semester of hers has closed.
 */
export function SemesterClosedCard({ s }: { s: SemesterSummary }) {
  if (s.state === "GRADUATED" && s.graduated) return <GraduatedCard s={s} />;
  if (s.state !== "CLOSED" || !s.semester) return null;
  const r = s.results;
  const good = !r || r.standing === "GOOD";
  return (
    <section aria-labelledby="sem-closed" className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-subtle text-ink-2">
          <Icon name="lock" size={24} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="sem-closed" className="text-label-lg text-ink">
            {s.semester.label} is closed
          </h2>
          <p className="text-body-sm text-ink-2">Your registered courses stay readable under My courses. Your results are final unless a result change is approved.</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="GPA" value={r ? gp(r.gpa) : "—"} mono />
        <Tile label="CGPA" value={r ? gp(r.cgpa) : "—"} mono />
        <div className="flex flex-col gap-1 rounded-md bg-subtle p-3">
          <dt className="text-body-sm text-ink-2">Standing</dt>
          <dd>{r ? <Badge tone={good ? "success" : "warning"}>{r.standingLabel}</Badge> : <span className="text-label text-ink-2">Not out yet</span>}</dd>
        </div>
        <Tile label="Carry-overs" value={s.carryOvers.length ? s.carryOvers.join(", ") : "None"} />
      </dl>
      {!r ? <p className="text-body-sm text-ink-2">Your results for this semester are not out yet. We tell you as soon as they are.</p> : null}
      {!good ? <p className="text-body-sm text-warning-ink">You are {r!.standingLabel.toLowerCase()}. Your study centre can tell you what comes next.</p> : null}
      <div className={cn("flex flex-col gap-3 rounded-md p-3 sm:flex-row sm:items-center", s.next ? "bg-brand-subtle" : "bg-subtle")}>
        <Icon name="event" className="hidden text-brand sm:block" />
        <p className="min-w-0 flex-1 text-body text-ink">
          {s.next ? (
            <>
              Registration for <strong>{s.next.semester.label}</strong> opens <strong>{formatDate(s.next.opensOn)}</strong>
              {s.next.feeLabel ? (
                <>
                  {" "}· platform fee <strong>{s.next.feeLabel}</strong>
                </>
              ) : null}
              .{s.carryOvers.length ? ` Your carry-over${s.carryOvers.length === 1 ? " is" : "s are"} ticked and locked on your list in the semester the course runs again.` : ""}
            </>
          ) : (
            "We email you when registration for the next semester opens."
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {r ? (
            <ButtonLink href="/results" size="sm" variant="secondary">
              See results
            </ButtonLink>
          ) : null}
          {s.next ? (
            <ButtonLink href="/registration" size="sm">
              Registration
            </ButtonLink>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Tile({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-md bg-subtle p-3">
      <dt className="text-body-sm text-ink-2">{label}</dt>
      <dd className={cn("text-h4 text-ink", mono && "font-mono tabular-nums")}>{value}</dd>
    </div>
  );
}

function GraduatedCard({ s }: { s: SemesterSummary }) {
  const g = s.graduated!;
  return (
    <section aria-labelledby="graduated" className="flex flex-col gap-4 rounded-lg border-2 border-brand bg-surface p-4 sm:p-6">
      <div className="flex items-start gap-4">
        <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand text-white">
          <Icon name="school" size={32} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="graduated" className="text-h3 text-ink">
            Congratulations!
          </h2>
          <p className="text-body text-ink">{g.message}</p>
        </div>
      </div>
      {s.results ? (
        <dl className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Tile label="Final CGPA" value={gp(s.results.cgpa)} mono />
          <Tile label="Programme" value={g.programme} />
        </dl>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row">
        <ButtonLink href={g.statementPath} external leadingIcon="download" size="lg">
          Download my statement (PDF)
        </ButtonLink>
        <ButtonLink href={g.progressPath} variant="secondary" size="lg">
          See my progress
        </ButtonLink>
      </div>
      <p className="text-body-sm text-ink-2">
        There is nothing more to register. Your results and statements stay under{" "}
        <Link href="/results" className="font-semibold text-brand underline-offset-4 hover:underline">
          Results
        </Link>
        .
      </p>
    </section>
  );
}
