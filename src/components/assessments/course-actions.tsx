"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { fromLocalInput } from "@/lib/b8";
import { useAction } from "@/lib/use-action";
import type { Assessment, AssessmentItem } from "@/lib/types-b8";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

/** AB-01 "New assessment": a quiz or an assignment with its title and dates; the rest is set in the builder. */
export function NewAssessment({ courseId, courseCode }: { courseId: string; courseCode: string }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"QUIZ" | "ASSIGNMENT">("QUIZ");
  const [title, setTitle] = useState("");
  const [opensAt, setOpensAt] = useState(() => `${new Date(Date.now() + 25 * 3_600_000).toISOString().slice(0, 10)}T08:00`);
  const [closesAt, setClosesAt] = useState("");

  async function create() {
    const path = kind === "QUIZ" ? "quizzes" : "assignments";
    const body = { title, opensAt: fromLocalInput(opensAt), closesAt: fromLocalInput(closesAt), ...(kind === "QUIZ" ? { attemptLimit: 1, showResults: "AFTER_SUBMIT", timeLimitMinutes: 20 } : { lateRule: "ACCEPT", latePenaltyPercent: 10, maxFileMb: 10, allowedTypes: ["pdf", "docx", "txt"], rubric: [] }) };
    const r = await act.run<Assessment>("create", "POST", `/assessments/courses/${courseId}/${path}`, body);
    if (r.ok) router.push(`/staff/assessments/${r.data.id}`);
  }

  return (
    <>
      <Button leadingIcon="add" onClick={() => setOpen(true)}>
        New assessment
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title={`New assessment · ${courseCode}`}
        description="It starts as a draft. You add the questions or the rubric next, then publish it."
        onSubmit={create}
        busy={act.busy === "create"}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "create"}>
              Create draft
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message} /> : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-label text-ink">What is it?</legend>
          {(
            [
              ["QUIZ", "Quiz", "Questions answered online with a timer; most are marked at once."],
              ["ASSIGNMENT", "Assignment", "Students upload a file; it is marked with a rubric."],
            ] as const
          ).map(([value, label, hint]) => (
            <label key={value} className="flex cursor-pointer items-start gap-3 rounded-md border border-line p-3">
              <input type="radio" name="kind" className="mt-1 size-5 accent-[var(--brand)]" checked={kind === value} onChange={() => setKind(value)} />
              <span className="flex flex-col">
                <span className="text-label-lg text-ink">{label}</span>
                <span className="text-body-sm text-ink-2">{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === "QUIZ" ? "Quiz 4 · Hash tables" : "Assignment 3 · Trees"} error={act.fields.title} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Opens" type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} error={act.fields.opensAt} hint="Lagos time" />
          <TextField label={kind === "QUIZ" ? "Closes" : "Due"} type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} error={act.fields.closesAt} hint="Lagos time" />
        </div>
      </Panel>
    </>
  );
}

/** AB-01d row menu: edit settings, results or marking, duplicate, close early, delete a draft. */
export function RowMenu({ item, lecturer }: { item: AssessmentItem; lecturer: boolean }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<"close" | "delete" | null>(null);
  const work = item.kind === "QUIZ" ? `/staff/assessments/${item.id}/results` : `/staff/assessments/${item.id}/submissions`;

  async function duplicate() {
    const r = await act.run<Assessment>("dup", "POST", `/assessments/${item.id}/duplicate`);
    if (r.ok) router.push(`/staff/assessments/${r.data.id}?copied=1`);
  }
  async function closeOrDelete() {
    const r = confirm === "delete" ? await act.run("x", "DELETE", `/assessments/${item.id}`) : await act.run("x", "POST", `/assessments/${item.id}/close`);
    if (r.ok) {
      setConfirm(null);
      setOpen(false);
      router.refresh();
    }
  }

  return (
    <>
      <Button variant="ghost" size="sm" leadingIcon="more_vert" aria-label={`Actions for ${item.title}`} onClick={() => setOpen(true)}>
        More
      </Button>
      <Panel open={open} onClose={() => setOpen(false)} title={item.title} description={item.stateLabel} width="sm">
        {act.error ? <Banner tone="danger" title={act.error.message} /> : null}
        <div className="flex flex-col gap-2">
          <ButtonLink href={`/staff/assessments/${item.id}`} variant="secondary" leadingIcon="edit" block>
            {lecturer && item.state !== "CLOSED" ? "Edit settings" : "Open settings"}
          </ButtonLink>
          {item.state !== "DRAFT" ? (
            <ButtonLink href={work} variant="secondary" leadingIcon="grading" block>
              {item.kind === "QUIZ" ? "Results" : "Marking"}
            </ButtonLink>
          ) : null}
          {lecturer ? (
            <>
              <Button variant="secondary" leadingIcon="content_copy" block loading={act.busy === "dup"} onClick={duplicate}>
                Duplicate
              </Button>
              {item.state === "OPEN" || item.state === "SCHEDULED" ? (
                <Button variant="secondary" leadingIcon="lock" block onClick={() => setConfirm("close")}>
                  Close early
                </Button>
              ) : null}
              {item.state === "DRAFT" ? (
                <Button variant="secondary" leadingIcon="delete" block onClick={() => setConfirm("delete")}>
                  Delete draft
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      </Panel>
      <Dialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        icon={confirm === "delete" ? "delete" : "lock"}
        title={confirm === "delete" ? `Delete ${item.title}?` : `Close ${item.title} now?`}
        alert
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={act.busy === "x"} onClick={closeOrDelete}>
              {confirm === "delete" ? "Delete draft" : "Close now"}
            </Button>
          </>
        }
      >
        {confirm === "delete" ? "The draft is removed. Its questions stay in the bank." : item.kind === "QUIZ" ? "Students can no longer start or continue it. Attempts in progress are submitted with what was saved." : "Students can no longer hand in work, including late work."}
      </Dialog>
    </>
  );
}
