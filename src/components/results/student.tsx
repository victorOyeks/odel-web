import Link from "next/link";
import type { MyResults, MySemester } from "@/lib/types-b6";
import { gp, GRADE_TONE, sc } from "@/lib/b6";
import { formatShort } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Icon } from "@/components/ui/icon";
import { TabLinks } from "@/components/ui/nav-bits";

export function StudentResultsTabs({ active }: { active: "semester" | "history" | "progress" | "transcripts" }) {
  return (
    <TabLinks
      label="Results"
      active={active}
      tabs={[
        { key: "semester", label: "This semester", href: "/results" },
        { key: "history", label: "CGPA history", href: "/results/history" },
        { key: "progress", label: "Progress", href: "/results/progress" },
        { key: "transcripts", label: "Transcripts", href: "/results/transcripts" },
      ]}
    />
  );
}

/** E-33 probation, E-34 a corrected result, the publication notice. */
export function ResultNotices({ notices }: { notices: MyResults["notices"] }) {
  const shown = notices.filter((n) => n.kind !== "PUBLISHED" && n.kind !== "HELD");
  if (!shown.length) return null;
  return (
    <div className="flex flex-col gap-3">
      {shown.map((n, i) => (
        <Banner key={i} tone={n.kind === "CHANGED" ? "info" : "warning"} icon={n.kind === "CHANGED" ? "edit_note" : "warning"} title={n.title} action={n.link && n.kind !== "CHANGED" ? <Link href="/results/history">See your CGPA history</Link> : undefined}>
          {n.body}
          {n.kind === "PROBATION" ? " A CGPA below 1.00 at the end of a semester means probation. Raise it next semester to return to good standing." : ""}
        </Banner>
      ))}
    </div>
  );
}

/** G-01b / G-01c held results. */
export function HeldNotice({ held, semester }: { held: { reason: string; message: string }; semester?: string }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border-2 border-warning bg-surface p-5">
      <div className="flex items-center gap-3">
        <span className="flex size-12 items-center justify-center rounded-full bg-warning-subtle">
          <Icon name="lock" size={24} className="text-warning" />
        </span>
        <div className="flex flex-col">
          <h2 className="text-h3 text-ink">{held.reason === "CONDUCT" ? "Results held: exam conduct case" : "Held by the university"}</h2>
          <p className="text-body text-ink-2">{semester ?? ""}</p>
        </div>
      </div>
      <p className="text-body-lg text-ink">{held.message}</p>
      <p className="text-body text-ink-2">
        {held.reason === "CONDUCT"
          ? "They are released automatically when the case is decided, and we email you."
          : "Your results appear here as soon as the university clears them, and we email you. This is not about the platform fee: results are never held for fees."}
      </p>
      <Link href="/results/history" className="inline-flex min-h-12 w-fit items-center gap-1 font-semibold text-brand hover:underline md:min-h-0">
        See your earlier results <Icon name="chevron_right" size={20} />
      </Link>
    </section>
  );
}

/** G-02 / G-02d / E-34: the semester's courses, GPA and CGPA, carry-overs, the statement and any correction. */
export function SemesterResults({ d }: { d: MySemester }) {
  const pending = d.courses.filter((c) => c.status === "INCOMPLETE").length;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["GPA", gp(d.gpa), d.gpaNote ?? `${d.points} points ÷ ${d.units} units`],
          ["CGPA", gp(d.cgpa), "every graded course to date"],
          ["Units", String(d.units), `${d.courses.filter((c) => (c.point ?? 0) > 0).reduce((a, c) => a + c.units, 0)} passed`],
          ["Standing", d.standingLabel ?? (d.standing === "PROBATION" ? "On probation" : "Good standing"), d.carryOvers.length ? `${d.carryOvers.length} carry-over${d.carryOvers.length === 1 ? "" : "s"}` : "no carry-overs"],
        ].map(([k, v, sub]) => (
          <div key={k} className={`flex flex-col gap-1 rounded-lg border bg-surface p-4 ${k === "Standing" && d.standing !== "GOOD" ? "border-warning" : "border-line"}`}>
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{v}</span>
            <span className="text-body-sm text-ink-2">{sub}</span>
          </div>
        ))}
      </div>
      {d.carryOvers.length ? (
        <Banner tone="warning" title={`Carry-over: ${d.carryOvers.join(", ")}`} action={<Link href="/registration">Register it next session</Link>}>
          You register a carried-over course again when it is next offered. It stays on your record until you pass it.
        </Banner>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
        <div className="flex flex-col gap-3">
          <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{`Results · ${d.semester.label}`}</caption>
              <thead className="bg-subtle text-label-sm text-ink-2">
                <tr>
                  {["Course", "Units", "CA", "Exam", "Total", "Grade", "Point"].map((h, i) => (
                    <th key={h} scope="col" className={`h-10 px-3 font-semibold ${i > 0 && i !== 5 ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.courses.map((c) => (
                  <tr key={c.code} className="border-t border-line">
                    <th scope="row" className="px-3 py-2 text-left font-normal">
                      <span className="block text-body text-ink">
                        <span className="font-mono font-semibold">{c.code}</span> · {c.title}
                      </span>
                      <span className="flex flex-wrap gap-1 pt-1">
                        {c.carryOver ? <Badge tone="danger">Carry-over</Badge> : null}
                        {c.status === "INCOMPLETE" ? <Badge tone="neutral">I · Incomplete</Badge> : null}
                        {c.amended ? <Badge tone="info">{c.amended.label}</Badge> : null}
                        {c.note ? <span className="text-body-sm text-ink-2">{c.note}</span> : null}
                      </span>
                    </th>
                    <td className="px-3 py-2 text-right font-mono text-body">{c.units}</td>
                    <td className="px-3 py-2 text-right font-mono text-body">{sc(c.ca)}</td>
                    <td className="px-3 py-2 text-right font-mono text-body">{sc(c.exam)}</td>
                    <td className="px-3 py-2 text-right font-mono text-body">{sc(c.total)}</td>
                    <td className="px-3 py-2">{c.grade ? <Badge tone={GRADE_TONE(c.grade)}>{c.grade}</Badge> : "—"}</td>
                    <td className="px-3 py-2 text-right font-mono text-body">{sc(c.point)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden" aria-label={`Results · ${d.semester.label}`}>
            {d.courses.map((c) => (
              <li key={c.code} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
                <div className="flex items-start gap-2">
                  <span className="min-w-0 flex-1 text-label text-ink">
                    <span className="font-mono">{c.code}</span> · {c.title}
                  </span>
                  {c.grade ? <Badge tone={GRADE_TONE(c.grade)}>{`${sc(c.total)} ${c.grade}`}</Badge> : null}
                </div>
                <span className="text-body-sm text-ink-2">{`${c.units} units · CA ${sc(c.ca)} · exam ${sc(c.exam)} · ${sc(c.point)} point${c.point === 1 ? "" : "s"}`}</span>
                <span className="flex flex-wrap gap-1">
                  {c.carryOver ? <Badge tone="danger">Carry-over</Badge> : null}
                  {c.status === "INCOMPLETE" ? <Badge tone="neutral">I · Incomplete</Badge> : null}
                  {c.amended ? <Badge tone="info">{c.amended.label}</Badge> : null}
                </span>
                {c.note ? <span className="text-body-sm text-ink-2">{c.note}</span> : null}
              </li>
            ))}
          </ul>
          {d.changes.length ? (
            <section aria-labelledby="why-h" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
              <h2 id="why-h" className="text-h4 text-ink">Why a result was changed</h2>
              {d.changes.map((c, i) => (
                <div key={i} className="flex flex-col gap-2">
                  <p className="text-body text-ink">
                    <span className="font-mono font-semibold">{c.courseCode}</span>
                    {` was corrected on ${formatShort(c.at).split(",")[0]}: ${c.old.total ?? ""} ${c.old.grade ?? ""} → ${c.new.total ?? ""} ${c.new.grade ?? ""}.`}
                  </p>
                  <p className="text-body text-ink-2">{c.reason}</p>
                  <ol className="flex flex-col gap-1 border-l-2 border-line pl-3 text-body-sm text-ink-2">
                    {c.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </section>
          ) : null}
        </div>
        {d.statement ? (
          <aside className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
            <h2 className="text-h4 text-ink">Statement of result</h2>
            <p className="text-body text-ink-2">{d.statement.amended ? `Amended statement (version ${d.statement.version}). It replaces the earlier one; the old code now shows as replaced.` : "Your official statement for this semester, with a code anyone can check."}</p>
            <a href={d.statement.url} className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-brand px-4 text-label text-white hover:brightness-110">
              <Icon name="download" /> Download statement (PDF)
            </a>
            <div className="flex flex-col gap-1 rounded-md bg-subtle p-3">
              <span className="text-body-sm text-ink-2">Verification code</span>
              <span className="font-mono text-h4 tracking-wider text-ink">{d.statement.code}</span>
              <Link href={`/verify-results?code=${encodeURIComponent(d.statement.code)}`} className="inline-flex min-h-12 items-center text-body-sm font-semibold text-brand hover:underline md:min-h-0">
                Check it at /verify-results
              </Link>
            </div>
            <p className="text-body-sm text-ink-2">Need a transcript for another institution? That comes with transcripts in a later release.</p>
          </aside>
        ) : null}
      </div>
      {pending ? <p className="text-body-sm text-ink-2">{`${pending} course${pending === 1 ? " is" : "s are"} Incomplete (I): not counted in your GPA until the grade comes in.`}</p> : null}
    </div>
  );
}
