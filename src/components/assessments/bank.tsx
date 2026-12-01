"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TYPE_LABEL, answerText, marks } from "@/lib/b8";
import { useAction } from "@/lib/use-action";
import type { Question } from "@/lib/types-b8";
import { Toast } from "@/components/b7/client-bits";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { QuestionForm } from "./question-form";

/** The right answer as the bank shows it. */
export function keyOf(q: Question): string {
  if (q.type === "FILL_IN") return (q.acceptedAnswers ?? []).join(" · ") || "No accepted answer";
  if (q.type === "SHORT_ANSWER") return "Marked by hand";
  return q.answer == null ? "No right answer marked" : answerText(q.type, q.answer, q.options);
}

/** The course's question bank: every question with its right answer, where it is used; new, edit, remove (lecturer). AB-03i when empty. */
export function BankList({ courseId, items, canEdit }: { courseId: string; items: Question[]; canEdit: boolean }) {
  const router = useRouter();
  const act = useAction();
  const [editing, setEditing] = useState<Question | "new" | null>(null);
  const [removing, setRemoving] = useState<Question | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function remove() {
    if (!removing) return;
    const r = await act.run("del", "DELETE", `/assessments/questions/${removing.id}`);
    if (r.ok) {
      setRemoving(null);
      setToast("Question removed from the bank");
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Toast text={toast} onClose={() => setToast(null)} />
      {canEdit ? (
        <div className="flex justify-end">
          <Button leadingIcon="add" onClick={() => setEditing("new")}>
            New question
          </Button>
        </div>
      ) : null}
      {items.length ? (
        <ol className="flex flex-col gap-3" aria-label="Questions in the bank">
          {items.map((q) => (
            <li key={q.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="info">{TYPE_LABEL[q.type]}</Badge>
                <span className="text-body-sm text-ink-2">{`${marks(q.marks)} mark${q.marks === 1 ? "" : "s"}${q.topic ? ` · ${q.topic}` : ""}`}</span>
                {q.usedIn?.length ? <span className="text-body-sm text-ink-2">{`· used in ${q.usedIn.join(", ")}`}</span> : null}
              </div>
              <p className="text-body-lg text-ink">{q.text}</p>
              <p className={`text-body-sm ${q.type !== "SHORT_ANSWER" && q.answer == null && !q.acceptedAnswers?.length ? "text-danger" : "text-ink-2"}`}>{`Right answer: ${keyOf(q)}`}</p>
              {canEdit ? (
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" leadingIcon="edit" onClick={() => setEditing(q)} aria-label={`Edit: ${q.text}`}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" leadingIcon="delete" onClick={() => setRemoving(q)} aria-label={`Remove: ${q.text}`}>
                    Remove
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <section className="rounded-lg border border-line bg-surface p-8 text-center">
          <p className="text-h4 text-ink">No questions in the bank yet</p>
          <p className="mt-1 text-body text-ink-2">{canEdit ? "Add one with New question. Questions you add to a quiz land here too." : "The lecturer has not added any questions yet."}</p>
        </section>
      )}
      {editing ? (
        <QuestionForm
          open
          courseId={courseId}
          question={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setToast(editing === "new" ? "Question added to the bank" : "Question updated");
            setEditing(null);
            router.refresh();
          }}
        />
      ) : null}
      <Dialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        icon="delete"
        alert
        title="Remove this question from the bank?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={act.busy === "del"} onClick={remove}>
              Remove
            </Button>
          </>
        }
      >
        {act.error ? <Banner tone="danger" title={act.error.message} /> : `Quizzes that already use it keep it.${removing?.usedIn?.length ? ` It is used in ${removing.usedIn.join(", ")}.` : ""}`}
      </Dialog>
    </div>
  );
}
