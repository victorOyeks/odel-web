"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { marks } from "@/lib/b8";
import { useAction } from "@/lib/use-action";
import type { ShortAnswer } from "@/lib/types-b8";
import { Toast } from "@/components/b7/client-bits";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { TextField } from "@/components/ui/text-field";

/** MK-05: one short answer beside the model answer; marks (halves) and optional feedback; the attempt's score is worked out again. */
function AnswerCard({ item, canMark }: { item: ShortAnswer; canMark: boolean }) {
  const act = useAction();
  const [value, setValue] = useState(item.awarded != null ? String(item.awarded) : "");
  const [feedback, setFeedback] = useState(item.feedback ?? "");
  const [saved, setSaved] = useState<number | null>(item.awarded ?? null);

  async function save() {
    const r = await act.run<ShortAnswer>("save", "PUT", `/assessments/attempts/${item.attemptId}/answers/${item.questionId}/mark`, { marks: Number(value), feedback: feedback.trim() || undefined });
    if (r.ok) setSaved(r.data.awarded ?? Number(value));
  }

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2 text-body-sm text-ink-2">
        <span className="font-semibold text-ink">{item.student.fullName}</span>
        <span>{`Question ${item.position}`}</span>
        <span>{`${item.student.matricNumber}${item.student.centreName ? ` · ${item.student.centreName}` : ""}`}</span>
        {saved != null ? <span className="font-semibold text-success-ink">{`Marked · ${marks(saved)} of ${marks(item.marks)}`}</span> : null}
      </div>
      <p className="rounded-md bg-subtle p-3 text-body-lg text-ink">{item.answer ?? "No answer"}</p>
      {canMark ? (
        <form
          noValidate
          className="flex flex-col gap-2 sm:flex-row sm:items-start"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <TextField label={`Marks (of ${marks(item.marks)})`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))} error={act.fields.marks ?? (act.error && !act.fields.marks ? act.error.message : undefined)} className="sm:max-w-40" />
          <TextArea label="Feedback (optional)" value={feedback} onChange={(e) => setFeedback(e.target.value)} className="flex-1" rows={2} />
          <Button type="submit" className="sm:mt-6" loading={act.busy === "save"} disabled={!value}>
            {saved != null ? "Save change" : "Save mark"}
          </Button>
        </form>
      ) : null}
    </li>
  );
}

/** MK-05 marking queue and MK-05b "All short answers marked" (scores final, students told). */
export function ShortAnswers({ assessmentId, items, toMark, canMark }: { assessmentId: string; items: ShortAnswer[]; toMark: number; canMark: boolean }) {
  const router = useRouter();
  const act = useAction();
  const [done, setDone] = useState<string | null>(null);
  // one question at a time reads best; with several short-answer questions each card says which
  const questions = items.filter((x, i) => items.findIndex((y) => y.questionId === x.questionId) === i);

  async function complete() {
    const r = await act.run<{ marked: number; toldStudents: number }>("done", "POST", `/assessments/${assessmentId}/short-answers/complete`);
    if (r.ok) {
      setDone(`All short answers marked · ${r.data.marked} marked · ${r.data.toldStudents} students told their scores`);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Toast text={done} onClose={() => setDone(null)} />
      {act.error ? <Banner tone="warning" title={act.error.message} /> : null}
      {questions.map((first) => (
        <section key={first.questionId} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
          <p className="text-body-sm text-ink-2">{`Question ${first.position} · ${marks(first.marks)} mark${first.marks === 1 ? "" : "s"}`}</p>
          <p className="text-body-lg font-semibold text-ink">{first.question}</p>
          {first.modelAnswer ? <p className="text-body text-ink-2">{`Model answer: ${first.modelAnswer}`}</p> : null}
        </section>
      ))}
      {items.length ? (
        <ol className="flex flex-col gap-3">
          {items.map((x) => (
            <AnswerCard key={`${x.attemptId}-${x.questionId}`} item={x} canMark={canMark} />
          ))}
        </ol>
      ) : (
        <section className="rounded-lg border border-line bg-surface p-8 text-center">
          <p className="text-h4 text-ink">{toMark ? "None on this page" : "Nothing left to mark"}</p>
          <p className="mt-1 text-body text-ink-2">{toMark ? "Clear the filter to see the rest." : "Every short answer has a mark. The other questions were marked automatically."}</p>
        </section>
      )}
      {canMark ? (
        <div className="flex justify-end">
          <Button leadingIcon="task_alt" onClick={complete} loading={act.busy === "done"}>
            Finish marking and tell students
          </Button>
        </div>
      ) : null}
    </div>
  );
}
