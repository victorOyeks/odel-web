"use client";

// XO-01b create a bank, XO-02b settings, XO-02c lock, XO-03/03b/03d the question editor, XO-03c review (approve / return).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import { DIFF_LABEL, Q_TONE, TYPE_LABEL } from "@/lib/b5";
import type { Bank, GuidePoint, QType, Question } from "@/lib/types-b5";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

export function CreateBankButton({ courses }: { courses: { id: string; code: string; title: string }[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const act = useAction();
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [topics, setTopics] = useState("");
  const [review, setReview] = useState(true);
  if (!courses.length) return null;
  async function save() {
    const r = await act.run<Bank>("save", "POST", "/exam/banks", { courseId, topics: topics.split(/\n|,/).map((t) => t.trim()).filter(Boolean), reviewRequired: review });
    if (r.ok) router.push(`/staff/question-banks/${r.data.id}?done=${encodeURIComponent(r.data.message ?? "Bank created")}`);
  }
  return (
    <>
      <Button leadingIcon="add" onClick={() => setOpen(true)}>
        Create a bank
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title="Create a question bank"
        description="One bank per course, kept from session to session. Lecturers add questions; you review and lock them."
        onSubmit={save}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "save"}>
              Create bank
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
        <SelectField label="Course" value={courseId} onChange={(e) => setCourseId(e.target.value)} error={act.fields.courseId}>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.title}
            </option>
          ))}
        </SelectField>
        <TextArea label="Topics" value={topics} onChange={(e) => setTopics(e.target.value)} placeholder={"Arrays\nLinked lists\nStacks and queues\nTrees"} hint="One per line (up to 40). Draw rules pick questions by topic and difficulty." error={act.fields.topics} />
        <Checkbox label="A second person reviews each question" hint="New and changed questions wait for you (or the ODeL admin) to approve them before they can be drawn." checked={review} onChange={(e) => setReview(e.target.checked)} />
      </Panel>
    </>
  );
}

export function BankActions({ bank, canAdd }: { bank: Bank; canAdd: boolean }) {
  const router = useRouter();
  const act = useAction();
  const [panel, setPanel] = useState<"settings" | "lock" | "unlock" | "add" | null>(null);
  const [until, setUntil] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const done = (m: string) => {
    setPanel(null);
    setMsg(m);
    router.refresh();
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {canAdd && bank.status === "OPEN" ? (
          <>
            <Button leadingIcon="add" onClick={() => setPanel("add")}>
              Add question
            </Button>
            <Link href={`/staff/question-banks/${bank.id}/import`} className="inline-flex h-12 items-center gap-2 rounded-md border-[1.5px] border-brand px-4 text-label text-brand hover:bg-brand-subtle md:h-10">
              <Icon name="upload_file" /> Import from a file
            </Link>
          </>
        ) : null}
        {bank.can.review && bank.counts.awaitingReview ? (
          <Button
            variant="secondary"
            leadingIcon="task_alt"
            loading={act.busy === "all"}
            onClick={async () => {
              const r = await act.run<{ message: string }>("all", "POST", `/exam/banks/${bank.id}/questions/approve`, { all: true });
              if (r.ok) done(r.data.message);
            }}
          >
            {`Approve all ${bank.counts.awaitingReview}`}
          </Button>
        ) : null}
        {bank.can.settings ? (
          <Button variant="ghost" leadingIcon="settings" onClick={() => setPanel("settings")}>
            Settings
          </Button>
        ) : null}
        {bank.can.lock ? (
          bank.status === "OPEN" ? (
            <Button variant="ghost" leadingIcon="lock" onClick={() => setPanel("lock")}>
              Lock for exam
            </Button>
          ) : (
            <Button variant="ghost" leadingIcon="lock_open" onClick={() => setPanel("unlock")}>
              Unlock
            </Button>
          )
        ) : null}
      </div>
      {msg ? <Banner tone="success" title={msg} /> : null}
      {act.error && !panel ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
      <Dialog
        open={panel === "lock"}
        onClose={() => setPanel(null)}
        icon="lock"
        iconClassName="text-brand"
        title={`Lock the ${bank.course.code} bank for the exam?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setPanel(null)}>
              Cancel
            </Button>
            <Button
              loading={act.busy === "lock"}
              onClick={async () => {
                const r = await act.run<Bank>("lock", "POST", `/exam/banks/${bank.id}/lock`, { until: until || null });
                if (r.ok) done(r.data.message ?? "Locked");
              }}
            >
              Lock bank
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-left">
          <p>Only approved questions are drawn ({bank.counts.approved}). Nobody can add, edit, import or review until it is unlocked.{bank.counts.awaitingReview ? ` ${bank.counts.awaitingReview} questions still awaiting review stay as they are and are not drawn.` : ""}</p>
          <TextField label="Locked until (optional)" type="date" value={until} onChange={(e) => setUntil(e.target.value)} hint="The last exam day that uses this bank." />
          {act.error ? <p className="text-body-sm text-danger">{act.error.message}</p> : null}
        </div>
      </Dialog>
      <Dialog
        open={panel === "unlock"}
        onClose={() => setPanel(null)}
        icon="lock_open"
        title={`Unlock the ${bank.course.code} bank?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setPanel(null)}>
              Keep locked
            </Button>
            <Button
              loading={act.busy === "unlock"}
              onClick={async () => {
                const r = await act.run<Bank>("unlock", "POST", `/exam/banks/${bank.id}/unlock`, { reason });
                if (r.ok) done(r.data.message ?? "Unlocked");
              }}
            >
              Unlock
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-left">
          <p>Published exams keep the questions they took. The next lock raises the version.</p>
          <TextArea label="Why unlock it?" value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} placeholder="Two questions need a correction before the make-up sitting." />
        </div>
      </Dialog>
      {panel === "settings" ? <BankSettings bank={bank} onClose={() => setPanel(null)} onSaved={done} /> : null}
      {panel === "add" ? <QuestionEditor bank={bank} onClose={() => setPanel(null)} onSaved={(q) => done(q.message ?? `Question ${q.number} added`)} /> : null}
    </>
  );
}

function BankSettings({ bank, onClose, onSaved }: { bank: Bank; onClose: () => void; onSaved: (m: string) => void }) {
  const act = useAction();
  const [topics, setTopics] = useState(bank.topics.map((t) => ({ id: t.id as string | null, name: t.name, total: t.total })));
  const [review, setReview] = useState(bank.reviewRequired);
  async function save() {
    const r = await act.run<Bank>("save", "PUT", `/exam/banks/${bank.id}/settings`, { topics: topics.map((t) => ({ id: t.id, name: t.name })), reviewRequired: review });
    if (r.ok) onSaved(r.data.message ?? "Settings saved");
  }
  return (
    <Panel
      open
      variant="sheet"
      onClose={onClose}
      title={`Bank settings · ${bank.course.code}`}
      description="Topics in the order draw rules show them. A topic with questions cannot be removed until they move."
      onSubmit={save}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            Save settings
          </Button>
        </>
      }
    >
      {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not save."} /> : null}
      <ul className="flex flex-col gap-2">
        {topics.map((t, i) => (
          <li key={t.id ?? `new-${i}`} className="flex items-end gap-2">
            <TextField label={`Topic ${i + 1}`} value={t.name} onChange={(e) => setTopics((xs) => xs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} hint={t.total ? `${t.total} questions` : undefined} />
            <Button variant="ghost" type="button" aria-label={`Remove ${t.name || "topic"}`} disabled={t.total > 0} onClick={() => setTopics((xs) => xs.filter((_, j) => j !== i))} className="mb-6 px-2">
              <Icon name="delete" />
            </Button>
          </li>
        ))}
      </ul>
      <Button variant="ghost" type="button" leadingIcon="add" className="w-fit" onClick={() => setTopics((xs) => [...xs, { id: null, name: "", total: 0 }])}>
        Add a topic
      </Button>
      <Checkbox label="A second person reviews each question" checked={review} onChange={(e) => setReview(e.target.checked)} />
    </Panel>
  );
}

type Opt = { id: string | null; text: string; correct: boolean };
export function QuestionEditor({ bank, question, onClose, onSaved }: { bank: Bank; question?: Question; onClose: () => void; onSaved: (q: Question) => void }) {
  const act = useAction();
  const [type, setType] = useState<QType>(question?.type ?? "SINGLE");
  const [text, setText] = useState(question?.text ?? "");
  const [topicId, setTopicId] = useState(question?.topic.id ?? bank.topics[0]?.id ?? "");
  const [difficulty, setDifficulty] = useState(question?.difficulty ?? "EASY");
  const [marks, setMarks] = useState(String(question?.marks ?? 1));
  const [opts, setOpts] = useState<Opt[]>(question && question.type !== "THEORY" && question.type !== "TRUE_FALSE" ? question.options : [0, 1, 2, 3].map(() => ({ id: null, text: "", correct: false })));
  const [tf, setTf] = useState(question?.type === "TRUE_FALSE" ? (question.options[0]?.correct ? "true" : "false") : "true");
  const [guide, setGuide] = useState<GuidePoint[]>(question?.markingGuide ?? [{ point: "", marks: 0 }]);
  const guideSum = guide.reduce((a, p) => a + (Number(p.marks) || 0), 0);
  const f = act.fields;
  async function save() {
    const body = {
      type,
      text,
      topicId,
      difficulty,
      marks: Number(marks),
      options: type === "THEORY" ? [] : type === "TRUE_FALSE" ? [{ text: "True", correct: tf === "true" }, { text: "False", correct: tf === "false" }] : opts.filter((o) => o.text.trim() || o.id),
      markingGuide: type === "THEORY" ? guide.filter((p) => p.point.trim()) : null,
      guideNote: null,
    };
    const r = question ? await act.run<Question>("save", "PUT", `/exam/banks/${bank.id}/questions/${question.id}`, body) : await act.run<Question>("save", "POST", `/exam/banks/${bank.id}/questions`, body);
    if (r.ok) onSaved(r.data);
  }
  return (
    <Panel
      open
      variant="sheet"
      onClose={onClose}
      title={question ? `Edit question ${question.number}` : "Add a question"}
      description={`${bank.course.code} bank${question?.status === "APPROVED" ? " · saving sends it back to review; published exams keep the version they took" : ""}`}
      onSubmit={save}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            {question ? "Save question" : "Add question"}
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(f).length ? <Banner tone="danger" title={act.error.message ?? "That did not save."} /> : null}
      <SelectField
        label="Type"
        value={type}
        onChange={(e) => {
          const t = e.target.value as QType;
          setType(t);
          if (t === "THEORY" && Number(marks) < 5) setMarks("15");
          if (t !== "THEORY" && Number(marks) > 10) setMarks("1");
        }}
        error={f.type}
      >
        {Object.entries(TYPE_LABEL).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </SelectField>
      <TextArea label="Question" value={text} onChange={(e) => setText(e.target.value)} error={f.text} maxLength={4000} />
      {type === "SINGLE" || type === "MULTIPLE" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-label text-ink">Options · {type === "SINGLE" ? "select the correct one" : "tick every correct one (at least two)"}</legend>
          {opts.map((o, i) => (
            <div key={o.id ?? `n${i}`} className="flex items-center gap-2">
              <input
                type={type === "SINGLE" ? "radio" : "checkbox"}
                name="correct"
                aria-label={`Option ${"ABCDEF"[i]} is correct`}
                checked={o.correct}
                onChange={() => setOpts((xs) => xs.map((x, j) => (type === "SINGLE" ? { ...x, correct: j === i } : j === i ? { ...x, correct: !x.correct } : x)))}
                className="size-5 shrink-0 accent-[var(--brand)]"
              />
              <span className="w-5 font-mono text-label text-ink-2">{"ABCDEF"[i]}</span>
              <input value={o.text} aria-label={`Option ${"ABCDEF"[i]}`} onChange={(e) => setOpts((xs) => xs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} className="h-12 min-w-0 flex-1 rounded-md border border-line-strong px-3 text-body-lg outline-none focus:outline-2 focus:outline-focus md:h-10" />
              <Button variant="ghost" type="button" size="sm" aria-label={`Remove option ${"ABCDEF"[i]}`} disabled={opts.length <= 2} onClick={() => setOpts((xs) => xs.filter((_, j) => j !== i))}>
                <Icon name="close" />
              </Button>
            </div>
          ))}
          {opts.length < 6 ? (
            <Button variant="ghost" type="button" size="sm" leadingIcon="add" className="w-fit" onClick={() => setOpts((xs) => [...xs, { id: null, text: "", correct: false }])}>
              Add an option
            </Button>
          ) : null}
          {f.options ? <p className="text-body-sm text-danger">{f.options}</p> : null}
        </fieldset>
      ) : null}
      {type === "TRUE_FALSE" ? (
        <SelectField label="The statement is" value={tf} onChange={(e) => setTf(e.target.value)} error={f.options}>
          <option value="true">True</option>
          <option value="false">False</option>
        </SelectField>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField label="Topic" value={topicId} onChange={(e) => setTopicId(e.target.value)} error={f.topicId}>
          {bank.topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value as "EASY")} error={f.difficulty}>
          {Object.entries(DIFF_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </SelectField>
        <TextField label="Marks" inputMode="numeric" value={marks} onChange={(e) => setMarks(e.target.value.replace(/[^0-9]/g, ""))} error={f.marks} hint={type === "THEORY" ? "1 to 100" : "1 to 10"} />
      </div>
      {type === "THEORY" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-label text-ink">Marking guide · markers see this, students do not</legend>
          {guide.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <input value={p.point} aria-label={`Point ${i + 1}`} placeholder="Push opening brackets" onChange={(e) => setGuide((xs) => xs.map((x, j) => (j === i ? { ...x, point: e.target.value } : x)))} className="h-12 min-w-0 flex-1 rounded-md border border-line-strong px-3 text-body outline-none focus:outline-2 focus:outline-focus md:h-10" />
              <input value={p.marks || ""} aria-label={`Marks for point ${i + 1}`} inputMode="numeric" onChange={(e) => setGuide((xs) => xs.map((x, j) => (j === i ? { ...x, marks: Number(e.target.value.replace(/[^0-9]/g, "")) } : x)))} className="h-12 w-16 rounded-md border border-line-strong px-3 text-body outline-none focus:outline-2 focus:outline-focus md:h-10" />
              <Button variant="ghost" type="button" size="sm" aria-label={`Remove point ${i + 1}`} disabled={guide.length <= 1} onClick={() => setGuide((xs) => xs.filter((_, j) => j !== i))}>
                <Icon name="close" />
              </Button>
            </div>
          ))}
          <div className="flex items-center gap-3">
            <Button variant="ghost" type="button" size="sm" leadingIcon="add" onClick={() => setGuide((xs) => [...xs, { point: "", marks: 0 }])}>
              Add a point
            </Button>
            <span className={`text-body-sm ${guideSum && guideSum !== Number(marks) ? "text-danger" : "text-ink-2"}`}>
              Total {guideSum} / {marks || 0}
            </span>
          </div>
          {f.markingGuide ? <p className="text-body-sm text-danger">{f.markingGuide}</p> : null}
          <p className="text-body-sm text-ink-2">Theory answers are marked on screen by the lecturer, question by question, without names.</p>
        </fieldset>
      ) : null}
    </Panel>
  );
}

/** XO-03 / XO-03c: one question, its review, edit, approve or return, retire. Opened from the list (?q=<id>). */
export function QuestionPanel({ bank, questionId, onClose }: { bank: Bank; questionId: string; onClose: () => void }) {
  const router = useRouter();
  const act = useAction();
  const [q, setQ] = useState<Question | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [returning, setReturning] = useState(false);
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [nextId, setNextId] = useState<{ id: string; number: number } | null>(null);
  useEffect(() => {
    let alive = true;
    api<Question>("GET", `/exam/banks/${bank.id}/questions/${questionId}`).then((r) => {
      if (!alive) return;
      if (r.ok) setQ(r.data);
      else setFailed(r.error.message ?? "We could not load this question.");
    });
    return () => {
      alive = false;
    };
  }, [bank.id, questionId]);
  async function review(kind: "approve" | "return") {
    const r = await act.run<{ question: Question; next: { id: string; number: number } | null }>(kind, "POST", `/exam/banks/${bank.id}/questions/${questionId}/${kind}`, kind === "return" ? { comment } : undefined);
    if (r.ok) {
      setQ(r.data.question);
      setMsg(r.data.question.message ?? null);
      setNextId(r.data.next);
      setReturning(false);
      router.refresh();
    }
  }
  if (editing && q)
    return (
      <QuestionEditor
        bank={bank}
        question={q}
        onClose={() => setEditing(false)}
        onSaved={(x) => {
          setQ(x);
          setMsg(x.message ?? "Saved");
          setEditing(false);
          router.refresh();
        }}
      />
    );
  return (
    <Panel
      open
      variant="sheet"
      onClose={onClose}
      title={q ? `Question ${q.number}` : "Question"}
      description={q ? `${q.topic.name} · ${DIFF_LABEL[q.difficulty]} · ${TYPE_LABEL[q.type]} · ${q.marks} mark${q.marks === 1 ? "" : "s"}` : undefined}
      footer={
        q ? (
          <>
            {q.can.retire ? (
              <Button
                variant="ghost"
                type="button"
                leadingIcon="delete"
                loading={act.busy === "del"}
                onClick={async () => {
                  const r = await act.run("del", "DELETE", `/exam/banks/${bank.id}/questions/${q.id}`);
                  if (r.ok) {
                    onClose();
                    router.refresh();
                  }
                }}
              >
                {q.usedInExams ? "Retire" : "Delete"}
              </Button>
            ) : null}
            {q.can.edit ? (
              <Button variant="secondary" type="button" leadingIcon="edit" onClick={() => setEditing(true)}>
                Edit
              </Button>
            ) : null}
            {q.can.review ? (
              <>
                <Button variant="secondary" type="button" onClick={() => setReturning(true)}>
                  Return to author
                </Button>
                <Button type="button" loading={act.busy === "approve"} onClick={() => review("approve")}>
                  Approve
                </Button>
              </>
            ) : null}
          </>
        ) : undefined
      }
    >
      {failed ? <Banner tone="danger" title={failed} /> : null}
      {!q && !failed ? <p className="text-body text-ink-2">Loading…</p> : null}
      {msg ? (
        <Banner tone="success" title={msg} action={nextId ? <a href={`?open=${nextId.id}`}>Next awaiting review: question {nextId.number}</a> : undefined} />
      ) : null}
      {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
      {q ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={Q_TONE[q.status]}>{q.status === "AWAITING_REVIEW" ? "Awaiting review" : q.status === "RETURNED" ? "Returned" : q.status === "APPROVED" ? "Approved" : "Retired"}</Badge>
            <span className="text-body-sm text-ink-2">
              By {q.author.fullName} · version {q.version}
              {q.usedInExams ? ` · used in ${q.usedInExams} exam${q.usedInExams === 1 ? "" : "s"}` : ""}
            </span>
          </div>
          {q.reviewComment ? <Banner tone="warning" title={`Returned by ${q.reviewedBy ?? "the reviewer"}`}>{q.reviewComment}</Banner> : null}
          <p className="text-body-lg whitespace-pre-wrap text-ink">{q.text}</p>
          {q.type !== "THEORY" ? (
            <ul className="flex flex-col gap-2">
              {(q.options ?? []).map((o, i) => (
                <li key={o.id} className={`flex items-center gap-3 rounded-md border p-3 ${o.correct ? "border-success bg-success-subtle" : "border-line"}`}>
                  <span className="font-mono text-label text-ink-2">{"ABCDEF"[i]}</span>
                  <span className="flex-1 text-body text-ink">{o.text}</span>
                  {o.correct ? <Icon name="check_circle" className="text-success" /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <section className="flex flex-col gap-2 rounded-md border border-line p-3">
              <h3 className="text-label text-ink">Marking guide</h3>
              {(q.markingGuide ?? []).map((p, i) => (
                <p key={i} className="flex justify-between text-body text-ink-2">
                  <span>{p.point}</span>
                  <span className="font-mono">{p.marks}</span>
                </p>
              ))}
              {!q.markingGuide?.length ? <p className="text-body text-ink-2">No guide written. Markers use their judgement.</p> : null}
            </section>
          )}
          {returning ? (
            <div className="flex flex-col gap-2 rounded-md border border-line p-3">
              <TextArea label="What should the author change?" value={comment} onChange={(e) => setComment(e.target.value)} error={act.fields.comment} placeholder="Option C is also true; reword it." />
              <div className="flex gap-2">
                <Button variant="ghost" type="button" onClick={() => setReturning(false)}>
                  Cancel
                </Button>
                <Button type="button" loading={act.busy === "return"} onClick={() => review("return")}>
                  Return with this comment
                </Button>
              </div>
              <p className="text-body-sm text-ink-2">The author gets a bell item and an email.</p>
            </div>
          ) : null}
        </>
      ) : null}
    </Panel>
  );
}

/** Opens the question panel for ?q= and clears it on close. */
export function QuestionFromQuery({ bank, questionId }: { bank: Bank; questionId: string | null }) {
  const router = useRouter();
  if (!questionId) return null;
  return <QuestionPanel key={questionId} bank={bank} questionId={questionId} onClose={() => router.replace(`/staff/question-banks/${bank.id}`, { scroll: false })} />;
}
