"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { TYPE_LABEL, marks } from "@/lib/b8";
import { api, messageOf } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import type { Assessment, Question, QuestionPage } from "@/lib/types-b8";
import { Toast } from "@/components/b7/client-bits";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { keyOf } from "./bank";
import { QuestionForm } from "./question-form";

/**
 * AB-03 the quiz's questions: reorder (up and down), edit (AB-03f), remove (AB-03g), new question (AB-03b) and add from the
 * bank (AB-03h, AB-03i). A published quiz's questions are read-only; its answer key can still be corrected from the bank.
 */
export function QuizQuestions({ a, focus }: { a: Assessment; focus?: string }) {
  const router = useRouter();
  const act = useAction();
  const questions = a.quiz?.questions ?? [];
  const draft = a.status === "DRAFT" && a.can.edit;
  const [editing, setEditing] = useState<Question | "new" | null>(() => questions.find((q) => q.id === focus) ?? null);
  const [removing, setRemoving] = useState<Question | null>(null);
  const [picking, setPicking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const total = questions.reduce((sum, q) => sum + q.marks, 0);

  async function setOrder(ids: string[], message: string) {
    const r = await act.run<Assessment>("order", "PUT", `/assessments/${a.id}/questions`, { questionIds: ids });
    if (r.ok) {
      setToast(message);
      router.refresh();
    }
    return r.ok;
  }
  const ids = questions.map((q) => q.id);
  const move = (i: number, by: number) => {
    const next = [...ids];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setOrder(next, `Question moved to number ${i + by + 1}`);
  };

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <Toast text={toast} onClose={() => setToast(null)} />
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-h4 text-ink">{`Questions (${questions.length}) · ${marks(total)} marks`}</h2>
        {draft ? (
          <>
            <Button variant="secondary" size="sm" leadingIcon="quiz" onClick={() => setPicking(true)}>
              Add from question bank
            </Button>
            <Button size="sm" leadingIcon="add" onClick={() => setEditing("new")}>
              New question
            </Button>
          </>
        ) : null}
      </div>
      {act.error ? <Banner tone="danger" title={act.error.message} /> : null}
      {questions.length ? (
        <ol className="flex flex-col divide-y divide-line">
          {questions.map((q, i) => (
            <li key={q.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
              <span className="w-8 shrink-0 font-mono text-label text-ink-2">{i + 1}.</span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-body-lg text-ink">{q.text}</p>
                <span className="flex flex-wrap items-center gap-2 text-body-sm text-ink-2">
                  <Badge tone="info">{TYPE_LABEL[q.type]}</Badge>
                  {`${marks(q.marks)} mark${q.marks === 1 ? "" : "s"}`}
                  <span className={q.type !== "SHORT_ANSWER" && q.answer == null && !q.acceptedAnswers?.length ? "font-semibold text-danger" : ""}>{`· ${keyOf(q)}`}</span>
                </span>
              </div>
              {a.can.edit ? (
                <div className="flex shrink-0 items-center gap-1">
                  {draft ? (
                    <>
                      <IconButton icon="arrow_upward" label={`Move question ${i + 1} up`} disabled={i === 0 || !!act.busy} onClick={() => move(i, -1)} />
                      <IconButton icon="arrow_downward" label={`Move question ${i + 1} down`} disabled={i === questions.length - 1 || !!act.busy} onClick={() => move(i, 1)} />
                    </>
                  ) : null}
                  <IconButton icon="edit" label={`Edit question ${i + 1}`} onClick={() => setEditing(q)} />
                  {draft ? <IconButton icon="delete" label={`Remove question ${i + 1}`} onClick={() => setRemoving(q)} /> : null}
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="py-6 text-center text-body text-ink-2">No questions yet. Add from the question bank or write a new one.</p>
      )}
      {editing ? (
        <QuestionForm
          open
          courseId={a.course.id}
          question={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          extra={
            editing !== "new" && draft ? (
              <Button variant="ghost" type="button" onClick={() => {
                setRemoving(editing);
                setEditing(null);
              }}>
                Remove from quiz
              </Button>
            ) : undefined
          }
          onSaved={async (saved) => {
            const isNew = editing === "new";
            setEditing(null);
            if (isNew) await setOrder([...ids, saved.id], "Question added");
            else {
              setToast("Question updated");
              router.refresh();
            }
          }}
        />
      ) : null}
      {picking ? <BankPicker a={a} onClose={() => setPicking(false)} onAdd={async (picked) => {
        const ok = await setOrder([...ids, ...picked], `${picked.length} question${picked.length === 1 ? "" : "s"} added`);
        if (ok) setPicking(false);
      }} busy={act.busy === "order"} /> : null}
      <Dialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        icon="delete"
        alert
        title="Remove this question from the quiz?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={act.busy === "order"}
              onClick={async () => {
                if (!removing) return;
                const ok = await setOrder(ids.filter((id) => id !== removing.id), "Question removed");
                if (ok) setRemoving(null);
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        {removing ? `The quiz drops to ${questions.length - 1} question${questions.length - 1 === 1 ? "" : "s"} and ${marks(total - removing.marks)} marks. It stays in the question bank.` : null}
      </Dialog>
    </section>
  );
}

function IconButton({ icon, label, onClick, disabled }: { icon: "arrow_upward" | "arrow_downward" | "edit" | "delete"; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex size-12 items-center justify-center rounded-md text-icon hover:bg-subtle disabled:opacity-30 md:size-10">
      <Icon name={icon} />
    </button>
  );
}

/** AB-03h: tick questions from the course's bank ("3 selected · 3 marks"), then add them; AB-03i when the bank is empty. */
function BankPicker({ a, onClose, onAdd, busy }: { a: Assessment; onClose: () => void; onAdd: (ids: string[]) => void; busy: boolean }) {
  const [items, setItems] = useState<Question[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const inQuiz = new Set((a.quiz?.questions ?? []).map((q) => q.id));

  useEffect(() => {
    let live = true;
    api<QuestionPage>("GET", `/assessments/courses/${a.course.id}/questions?size=100`).then((r) => {
      if (!live) return;
      if (r.ok) setItems(r.data.items);
      else setError(messageOf(r.error));
    });
    return () => {
      live = false;
    };
  }, [a.course.id]);
  const shown = (items ?? []).filter((q) => !search || q.text.toLowerCase().includes(search.toLowerCase()) || (q.topic ?? "").toLowerCase().includes(search.toLowerCase()));
  const pickedMarks = (items ?? []).filter((q) => picked.includes(q.id)).reduce((sum, q) => sum + q.marks, 0);

  return (
    <Panel
      open
      onClose={onClose}
      width="lg"
      title={`Add from the ${a.course.code} bank`}
      description={picked.length ? `${picked.length} selected · ${marks(pickedMarks)} marks` : "Tick the questions to add. Questions already in this quiz are not listed."}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!picked.length} loading={busy} onClick={() => onAdd(picked)}>
            {picked.length ? `Add ${picked.length} question${picked.length === 1 ? "" : "s"}` : "Add questions"}
          </Button>
        </>
      }
    >
      {error ? <Banner tone="danger" title={error} /> : null}
      <label className="flex flex-col gap-1">
        <span className="text-label text-ink">Search the bank</span>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Words in the question or a topic" className="h-12 rounded-md border border-line-strong px-3.5 text-body-lg outline-none focus:outline-2 focus:outline-focus" />
      </label>
      {items === null && !error ? <p className="text-body text-ink-2">Loading the bank…</p> : null}
      {items && !items.length ? <p className="py-4 text-center text-body text-ink-2">No questions in the bank yet. Close this and use New question.</p> : null}
      <ul className="flex flex-col divide-y divide-line">
        {shown
          .filter((q) => !inQuiz.has(q.id))
          .map((q) => (
            <li key={q.id}>
              <label className="flex cursor-pointer items-start gap-3 py-3">
                <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--brand)]" checked={picked.includes(q.id)} onChange={() => setPicked(picked.includes(q.id) ? picked.filter((x) => x !== q.id) : [...picked, q.id])} />
                <span className="flex flex-col gap-1">
                  <span className="text-body-lg text-ink">{q.text}</span>
                  <span className="text-body-sm text-ink-2">{`${TYPE_LABEL[q.type]} · ${marks(q.marks)} mark${q.marks === 1 ? "" : "s"}${q.topic ? ` · ${q.topic}` : ""}${q.usedIn?.length ? ` · used in ${q.usedIn.join(", ")}` : ""}`}</span>
                </span>
              </label>
            </li>
          ))}
      </ul>
    </Panel>
  );
}
