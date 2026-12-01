"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { marks } from "@/lib/b8";
import { useAction } from "@/lib/use-action";
import type { OriginalityReport, SubmissionDetail } from "@/lib/types-b8";
import { Toast } from "@/components/b7/client-bits";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";

/**
 * MK-02 / MK-02b mark a submission with the rubric: one level per line, a comment per line, overall feedback, the late
 * penalty worked out ("8 − 1 late = 7 of 10"). After release a change needs a reason; the student is told (MK-08b, MK-06c).
 */
export function RubricMarking({ s, canMark, nextHref }: { s: SubmissionDetail; canMark: boolean; nextHref: string }) {
  const router = useRouter();
  const act = useAction();
  const [chosen, setChosen] = useState<Record<string, string>>(() => Object.fromEntries(s.rubric.filter((c) => c.chosenLevelId).map((c) => [c.id, c.chosenLevelId!])));
  const [comments, setComments] = useState<Record<string, string>>(() => Object.fromEntries(s.rubric.map((c) => [c.id, c.comment ?? ""])));
  const [feedback, setFeedback] = useState(s.feedback ?? "");
  const [reason, setReason] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const released = s.status === "RELEASED";

  const mark = s.rubric.reduce((sum, c) => sum + (c.levels.find((l) => l.id === chosen[c.id])?.marks ?? 0), 0);
  const penalty = s.late ? Math.round(((s.assessment.totalMarks * (s.assessment.latePenaltyPercent ?? 0)) / 100) * 100) / 100 : 0;
  const final = Math.max(0, mark - penalty);
  const allChosen = s.rubric.every((c) => chosen[c.id]);

  async function save() {
    const body = { criteria: s.rubric.map((c) => ({ criterionId: c.id, levelId: chosen[c.id], comment: comments[c.id]?.trim() || undefined })), feedback, reason: reason.trim() || undefined };
    const r = await act.run<SubmissionDetail>("save", "PUT", `/assessments/submissions/${s.id}/mark`, body);
    if (r.ok) {
      setToast(released ? `Mark changed to ${marks(r.data.finalMark)} · ${s.student.fullName} is told` : `Marked · ${marks(r.data.finalMark)} of ${marks(s.assessment.totalMarks)}`);
      setReason("");
      router.refresh();
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Toast text={toast} onClose={() => setToast(null)} />
      <h2 className="text-h4 text-ink">Rubric</h2>
      {s.originality.flagged && s.originality.decision !== "CLEARED" ? <Banner tone="warning" title="On hold for originality">You can mark it; the mark waits at release until the lecturer clears it.</Banner> : null}
      {act.error && act.error.error !== "reason_needed" ? <Banner tone="danger" title={act.error.message} /> : null}
      {s.rubric.map((c) => (
        <fieldset key={c.id} className="flex flex-col gap-2 border-t border-line pt-3" disabled={!canMark}>
          <legend className="float-left mb-1 w-full text-label-lg text-ink">{`${c.title} · of ${marks(c.maxMarks)}`}</legend>
          <div className="flex flex-wrap gap-2">
            {c.levels.map((l) => (
              <label key={l.id} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-3 text-body md:min-h-10 ${chosen[c.id] === l.id ? "border-brand bg-brand-subtle text-brand" : "border-line-strong text-ink"}`}>
                <input type="radio" name={`c-${c.id}`} className="size-4 accent-[var(--brand)]" checked={chosen[c.id] === l.id} onChange={() => setChosen({ ...chosen, [c.id]: l.id })} />
                {`${l.label} · ${marks(l.marks)}`}
              </label>
            ))}
          </div>
          {act.fields[c.id] ? <p className="text-body-sm text-danger">{act.fields[c.id]}</p> : null}
          <TextArea label={`Comment on ${c.title.toLowerCase()} (optional)`} rows={2} value={comments[c.id] ?? ""} onChange={(e) => setComments({ ...comments, [c.id]: e.target.value })} />
        </fieldset>
      ))}
      <TextArea label="Overall feedback" value={feedback} onChange={(e) => setFeedback(e.target.value)} disabled={!canMark} hint="The student reads this with the mark once it is released." />
      <p className="rounded-md bg-subtle p-3 font-mono text-label-lg text-ink" role="status">
        {s.late && penalty ? `${marks(mark)} − ${marks(penalty)} late = ${marks(final)} of ${marks(s.assessment.totalMarks)}` : `${marks(mark)} of ${marks(s.assessment.totalMarks)}`}
      </p>
      {released && canMark ? <TextArea label="Reason for changing a released mark" value={reason} onChange={(e) => setReason(e.target.value)} error={act.error?.error === "reason_needed" ? act.error.message : undefined} hint="The change is logged with the old and new marks, and the student is told." /> : null}
      {canMark ? (
        <div className="flex flex-wrap justify-end gap-3">
          <ButtonLink href={nextHref} variant="ghost">
            Back to the list
          </ButtonLink>
          <Button type="submit" loading={act.busy === "save"} disabled={!allChosen}>
            {released ? "Save change" : "Save mark"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

/** MK-03 originality report (staff only): similarity, sources, matching passages; the lecturer clears it or keeps it on hold. */
export function OriginalityCard({ submissionId, report, canDecide }: { submissionId: string; report: OriginalityReport; canDecide: boolean }) {
  const router = useRouter();
  const act = useAction();
  const [note, setNote] = useState(report.decisionNote ?? "");
  const [toast, setToast] = useState<string | null>(null);

  async function decide(decision: "CLEAR" | "HOLD") {
    const r = await act.run<OriginalityReport>(decision, "PUT", `/assessments/submissions/${submissionId}/originality`, { decision, note });
    if (r.ok) {
      setToast(decision === "CLEAR" ? "Cleared · the mark goes out with the next release" : "Kept on hold · the mark is not released");
      router.refresh();
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <Toast text={toast} onClose={() => setToast(null)} />
      <h2 className="text-h4 text-ink">Originality</h2>
      {report.status === "PENDING" ? <p className="text-body text-ink-2">The check is running. It usually takes under a minute; refresh to see it.</p> : null}
      {report.status === "NO_TEXT" ? <p className="text-body text-ink-2">We could not read text in this file; check it by eye.</p> : null}
      {report.status === "FAILED" ? <p className="text-body text-warning-ink">The check could not finish. Check the file by eye.</p> : null}
      {report.status === "DONE" ? (
        <>
          <p className="flex items-baseline gap-2">
            <span className={`font-mono text-h2 tabular-nums ${report.flagged ? "text-danger" : "text-ink"}`}>{`${report.similarityPercent ?? 0}%`}</span>
            <span className="text-body text-ink-2">{report.flagged ? "similar · flagged (30% or more)" : "similar · below the 30% flag"}</span>
          </p>
          {report.sources?.length ? (
            <ul className="flex flex-col gap-1 text-body">
              {report.sources.map((x) => (
                <li key={x.label} className="flex gap-2">
                  <span className="flex-1 text-ink">{x.label}</span>
                  <span className="font-mono tabular-nums text-ink-2">{`${x.percent}%`}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body text-ink-2">No matching work found.</p>
          )}
          {report.passages?.length ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-label text-ink">Matching passages</h3>
              {report.passages.map((p, i) => (
                <blockquote key={i} className="border-l-4 border-warning bg-warning-subtle px-3 py-2 text-body text-ink">
                  {p.text}
                  <span className="block text-body-sm text-ink-2">{p.source}</span>
                </blockquote>
              ))}
            </div>
          ) : null}
          {report.decision ? <p className="text-label text-ink">{report.decision === "CLEARED" ? `Cleared${report.decisionNote ? ` · ${report.decisionNote}` : ""}` : `Kept on hold${report.decisionNote ? ` · ${report.decisionNote}` : ""}`}</p> : null}
          {canDecide && report.flagged ? (
            <div className="flex flex-col gap-2">
              {act.error ? <Banner tone="danger" title={act.error.message} /> : null}
              <TextArea label="Note (for the record)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => decide("HOLD")} loading={act.busy === "HOLD"}>
                  Keep on hold
                </Button>
                <Button onClick={() => decide("CLEAR")} loading={act.busy === "CLEAR"}>
                  Clear and release with the others
                </Button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
      <p className="text-body-sm text-ink-2">Only staff see this report. Work is compared with this course&apos;s other submissions, this session and earlier ones.</p>
    </section>
  );
}
