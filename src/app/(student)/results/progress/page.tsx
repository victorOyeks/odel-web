import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MyProgress } from "@/lib/types-b6";
import { StudentFrame } from "@/components/student/home";
import { Banner } from "@/components/ui/banner";
import { PageState } from "@/components/ui/page-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { RetryButton } from "@/components/states/retry-button";
import { StudentResultsTabs } from "@/components/results/student";

export const metadata: Metadata = { title: "Progress to graduation" };

/** G-04 units passed, carry-overs; G-04b a final-year student who has met the requirements (or what is still missing). */
export default async function ProgressPage() {
  const s = await requireStudent();
  const r = await apiGet<MyProgress>("/results/me/progress");
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="results" title="Results">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">Progress to graduation</h1>
        <p className="text-body text-ink-2">{r.ok ? `${r.data.programme?.name ?? s.profile.programme.name} · ${r.data.level}L of ${r.data.finalLevel}L` : s.profile.programme.name}</p>
      </div>
      <StudentResultsTabs active="progress" />
      {!r.ok ? (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="error" action={<RetryButton variant="secondary" />}>
            We could not load your progress. Check your connection and try again.
          </PageState>
        </section>
      ) : (
        (() => {
          const d = r.data;
          const g = d.graduation;
          const cls = g.degreeClass;
          return (
            <>
              {g.status === "ELIGIBLE" ? (
                <Banner tone="success" title="You have met the requirements">
                  {`The Registry will confirm your graduation and class of degree${cls ? ` (${cls})` : ""}. We will email you when it is confirmed.`}
                </Banner>
              ) : g.status === "NOT_ELIGIBLE" ? (
                <Banner tone="warning" title="Not yet: something is still outstanding">
                  {g.reasons.join("; ")}. Clear it, then the Registry can confirm your graduation.
                </Banner>
              ) : null}
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
                <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5">
                  <div className="flex items-end justify-between gap-3">
                    <span className="text-h2 text-ink">{d.unitsRequired != null ? `${d.unitsPassed} of ${d.unitsRequired} units` : `${d.unitsPassed} units passed`}</span>
                    <span className="text-body text-ink-2">{d.unitsRequired != null && d.percent != null ? `${d.percent}%` : ""}</span>
                  </div>
                  {/* With no total set for the programme there is nothing to measure against: no bar stuck at 0%. */}
                  {d.unitsRequired != null ? (
                    <ProgressBar label="Units passed toward graduation" value={d.percent ?? 0} />
                  ) : (
                    <p className="text-body text-ink-2">{`${d.programme?.name ?? "Your programme"} has no total number of units set yet, so you are measured by level: you finish at ${d.finalLevel}L.`}</p>
                  )}
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {[
                      ["Level", `${d.level}L of ${d.finalLevel}L`],
                      ["Units passed", String(d.unitsPassed)],
                      ["Carry-overs", String(d.carryOvers.length)],
                    ].map(([k, v]) => (
                      <div key={k} className="flex flex-col rounded-md bg-subtle p-3">
                        <dt className="text-body-sm text-ink-2">{k}</dt>
                        <dd className="text-label-lg text-ink">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-body text-ink-2">{g.message ?? "The Registry confirms graduation eligibility after your final-level results."}</p>
                </section>
                <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
                  <h2 className="text-h4 text-ink">Carry-overs</h2>
                  {d.carryOvers.length ? (
                    <ul className="flex flex-col gap-2">
                      {d.carryOvers.map((c) => (
                        <li key={c.code} className="flex flex-col rounded-md bg-danger-subtle px-3 py-2">
                          <span className="text-label text-ink">
                            <span className="font-mono">{c.code}</span>
                            {c.title ? ` · ${c.title}` : ""}
                          </span>
                          <span className="text-body-sm text-ink-2">{`${c.units} units · from ${c.from}. Register it again when it is next offered.`}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-body text-ink-2">None. Every course you have taken so far is passed.</p>
                  )}
                </section>
              </div>
            </>
          );
        })()
      )}
    </StudentFrame>
  );
}
