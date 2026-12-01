"use client";

import { useState } from "react";
import { TYPE_LABEL } from "@/lib/b8";
import { useAction } from "@/lib/use-action";
import type { Question, QuestionIn, QuestionType } from "@/lib/types-b8";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

/**
 * AB-03b new question / AB-03f edit question: the four kinds, the right answer, marks and topic. `question` edits one
 * (PUT /assessments/questions/{id}); without it the question is added to the course's bank.
 */
export function QuestionForm({ open, onClose, courseId, question, onSaved, extra }: { open: boolean; onClose: () => void; courseId: string; question?: Question | null; onSaved: (q: Question) => void; extra?: React.ReactNode }) {
  const act = useAction();
  const [type, setType] = useState<QuestionType>(question?.type ?? "MCQ");
  const [text, setText] = useState(question?.text ?? "");
  const [options, setOptions] = useState<string[]>(question?.options?.length ? question.options : ["", "", "", ""]);
  const [answer, setAnswer] = useState(question?.answer ?? "");
  const [accepted, setAccepted] = useState((question?.acceptedAnswers ?? []).join("\n"));
  const [modelAnswer, setModelAnswer] = useState(question?.modelAnswer ?? "");
  const [marksText, setMarksText] = useState(String(question?.marks ?? 1));
  const [topic, setTopic] = useState(question?.topic ?? "");

  async function save() {
    const body: QuestionIn = { type, text, marks: Number(marksText), topic: topic.trim() || undefined };
    if (type === "MCQ") {
      body.options = options;
      body.answer = answer;
    }
    if (type === "TRUE_FALSE") body.answer = answer;
    if (type === "FILL_IN") body.acceptedAnswers = accepted.split("\n").map((v) => v.trim()).filter(Boolean);
    if (type === "SHORT_ANSWER") body.modelAnswer = modelAnswer.trim() || undefined;
    const r = question ? await act.run<Question>("save", "PUT", `/assessments/questions/${question.id}`, body) : await act.run<Question>("save", "POST", `/assessments/courses/${courseId}/questions`, body);
    if (r.ok) onSaved(r.data);
  }

  const noAnswer = !!question && (type === "MCQ" || type === "TRUE_FALSE") && !question.answer;
  return (
    <Panel
      open={open}
      onClose={onClose}
      variant="sheet"
      title={question ? "Edit question" : "New question"}
      description={question ? "Changing only the right answer re-marks every submitted attempt; the change is logged." : "It goes into the course's question bank too, so you can reuse it."}
      onSubmit={save}
      busy={act.busy === "save"}
      footer={
        <>
          {extra}
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            {question ? "Save changes" : "Add question"}
          </Button>
        </>
      }
    >
      {noAnswer ? <Banner tone="warning" title="No right answer marked" /> : null}
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message} /> : null}
      <SelectField label="Kind of question" value={type} onChange={(e) => setType(e.target.value as QuestionType)} error={act.fields.type}>
        {(Object.keys(TYPE_LABEL) as QuestionType[]).map((t) => (
          <option key={t} value={t}>
            {TYPE_LABEL[t]}
          </option>
        ))}
      </SelectField>
      <TextArea label="Question" value={text} onChange={(e) => setText(e.target.value)} error={act.fields.text} hint={type === "FILL_IN" ? "Show the gap with underscores: “Adding to a stack is called a ______.”" : undefined} />
      {type === "MCQ" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-label text-ink">Options · tick the right one</legend>
          {options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="radio" name="right" aria-label={`Option ${String.fromCharCode(65 + i)} is right`} className="mt-6 size-5 shrink-0 accent-[var(--brand)]" checked={answer === String(i)} onChange={() => setAnswer(String(i))} />
              <TextField label={`Option ${String.fromCharCode(65 + i)}`} value={o} onChange={(e) => setOptions(options.map((x, k) => (k === i ? e.target.value : x)))} />
              {options.length > 2 ? (
                <button
                  type="button"
                  aria-label={`Remove option ${String.fromCharCode(65 + i)}`}
                  className="mt-6 flex size-12 shrink-0 items-center justify-center rounded-md text-icon hover:bg-subtle"
                  onClick={() => {
                    setOptions(options.filter((_, k) => k !== i));
                    if (answer === String(i)) setAnswer("");
                    else if (Number(answer) > i) setAnswer(String(Number(answer) - 1));
                  }}
                >
                  <Icon name="delete" />
                </button>
              ) : null}
            </div>
          ))}
          {options.length < 6 ? (
            <Button variant="ghost" size="sm" type="button" leadingIcon="add" className="w-fit" onClick={() => setOptions([...options, ""])}>
              Add an option
            </Button>
          ) : null}
          {act.fields.options || act.fields.answer ? <p className="text-body-sm text-danger">{act.fields.options ?? act.fields.answer}</p> : null}
        </fieldset>
      ) : null}
      {type === "TRUE_FALSE" ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="text-label text-ink">The right answer</legend>
          <div className="flex gap-4">
            {(["true", "false"] as const).map((v) => (
              <label key={v} className="flex min-h-12 items-center gap-2 text-body-lg">
                <input type="radio" name="tf" className="size-5 accent-[var(--brand)]" checked={answer === v} onChange={() => setAnswer(v)} />
                {v === "true" ? "True" : "False"}
              </label>
            ))}
          </div>
          {act.fields.answer ? <p className="text-body-sm text-danger">{act.fields.answer}</p> : null}
        </fieldset>
      ) : null}
      {type === "FILL_IN" ? <TextArea label="Accepted answers, one per line" value={accepted} onChange={(e) => setAccepted(e.target.value)} error={act.fields.acceptedAnswers} hint="Capital letters and spaces do not matter: “Linked List” and “linkedlist” are the same." /> : null}
      {type === "SHORT_ANSWER" ? <TextArea label="Model answer for the marker" value={modelAnswer} onChange={(e) => setModelAnswer(e.target.value)} hint="Short answers are marked by hand. Students never see this." /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Marks" inputMode="decimal" value={marksText} onChange={(e) => setMarksText(e.target.value.replace(/[^0-9.]/g, ""))} error={act.fields.marks} hint="0.5 to 20, in halves" />
        <TextField label="Topic (optional)" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Stacks" />
      </div>
    </Panel>
  );
}
