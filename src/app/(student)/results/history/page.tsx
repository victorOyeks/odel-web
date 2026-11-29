import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MyHistory } from "@/lib/types-b6";
import { gp } from "@/lib/b6";
import { StudentFrame } from "@/components/student/home";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";
import { StudentResultsTabs } from "@/components/results/student";

export const metadata: Metadata = { title: "CGPA history" };

/** G-03 every semester's GPA and the CGPA after it; platform semesters open their results. */
export default async function HistoryPage() {
  const s = await requireStudent();
  const r = await apiGet<MyHistory>("/results/me/history");
  const max = 5;
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="results" title="Results">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">CGPA history</h1>
        <p className="text-body text-ink-2">{r.ok ? `CGPA ${gp(r.data.cgpa)} · ${r.data.unitsCounted} units counted · on a 5-point scale` : "Your GPA each semester"}</p>
      </div>
      <StudentResultsTabs active="history" />
      {!r.ok ? (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="error" action={<RetryButton variant="secondary" />}>
            We could not load your history. Check your connection and try again.
          </PageState>
        </section>
      ) : r.data.items.length ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
          <ul className="flex flex-col gap-3">
            {r.data.items.map((x) => {
              const inner = (
                <>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-label-lg text-ink">{x.label}</span>
                    <span className="text-body text-ink-2">{`${x.level ? `${x.level}L · ` : ""}${x.units} units · ${x.source === "EARLIER" ? "before the platform" : "on the platform"}`}</span>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-mono text-body text-ink">{`GPA ${gp(x.gpa)}`}</span>
                    <span className="font-mono text-body-sm text-ink-2">{`CGPA ${gp(x.cgpa)}`}</span>
                  </div>
                  {x.standing && x.standing !== "GOOD" ? <Badge tone="warning">{x.standing === "PROBATION" ? "Probation" : "Advised to withdraw"}</Badge> : null}
                  {x.open && x.semesterId ? <Icon name="chevron_right" className="text-icon-2" /> : null}
                </>
              );
              return (
                <li key={x.label}>
                  {x.open && x.semesterId ? (
                    <Link href={`/results/semesters/${x.semesterId}`} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-4 hover:border-brand">
                      {inner}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 rounded-lg border border-line bg-surface p-4">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
          <section aria-label="GPA by semester" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
            <h2 className="text-h4 text-ink">GPA by semester</h2>
            <ul className="flex flex-col gap-2">
              {[...r.data.items].reverse().map((x) => (
                <li key={x.label} className="flex items-center gap-3">
                  <span className="w-28 shrink-0 text-body-sm text-ink-2">{x.label.replace(" semester", "")}</span>
                  <span className="h-3 flex-1 rounded-full bg-subtle">
                    <span className="block h-3 rounded-full bg-brand" style={{ width: `${((x.gpa ?? 0) / max) * 100}%` }} />
                  </span>
                  <span className="w-12 text-right font-mono text-body text-ink">{gp(x.gpa)}</span>
                </li>
              ))}
            </ul>
            <p className="text-body-sm text-ink-2">Every attempt counts in the CGPA. Earlier semesters come from the university&apos;s records.</p>
          </section>
        </div>
      ) : (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="empty" title="No results yet">
            Your GPA for each semester shows here once results are published.
          </PageState>
        </section>
      )}
    </StudentFrame>
  );
}
