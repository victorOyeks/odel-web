"use client";

// XO-05c/d create an exam; XO-05 set it: draw rules by topic × difficulty with live "enough questions?" checks (XO-05b),
// Section B theory (answer n of m), duration and shuffles; paper exams: the question paper, print time, marks, scores due
// (XO-05e … XO-05h); publish and unpublish.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { Bank, Exam, ExamList, QuestionRow } from "@/lib/types-b5";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/text-field";
import { putFile } from "./upload";

export function CreateExamButton({ courses }: { courses: ExamList["courses"] }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [mode, setMode] = useState<"CBT" | "PAPER">("CBT");
  if (!courses.length) return null;
  const c = courses.find((x) => x.id === courseId);
  return (
    <>
      <Button leadingIcon="add" onClick={() => setOpen(true)}>
        Set an exam
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title="Set an exam"
        description="One exam per course this semester. You choose the questions next."
        onSubmit={async () => {
          const r = await act.run<Exam>("save", "POST", "/exam/exams", { courseId, semesterId: null, mode });
          if (r.ok) router.push(`/staff/exams/${r.data.id}`);
        }}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "save"}>
              Continue
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
        <SelectField label="Course" value={courseId} onChange={(e) => setCourseId(e.target.value)} error={act.fields.courseId}>
          {courses.map((x) => (
            <option key={x.id} value={x.id}>
              {x.code} · {x.title}
            </option>
          ))}
        </SelectField>
        <SelectField label="How students sit it" value={mode} onChange={(e) => setMode(e.target.value as "CBT")} hint={mode === "CBT" ? (c?.hasBank ? "On the computers at study centres that run CBT, a different paper per student." : `${c?.code ?? "This course"} has no question bank yet: create it first.`) : "Written at the centres; the lecturer uploads the scores from a spreadsheet."}>
          <option value="CBT">CBT at centres</option>
          <option value="PAPER">Paper at centres</option>
        </SelectField>
      </Panel>
    </>
  );
}

type EditRule = { topicId: string; type: string; easy: number; medium: number; hard: number };

export function ExamSetup({ exam: initial, bank, theory }: { exam: Exam; bank: Bank | null; theory: QuestionRow[] }) {
  const router = useRouter();
  const act = useAction();
  const [exam, setExam] = useState(initial);
  const editable = exam.can.edit;
  const [rules, setRules] = useState<EditRule[]>(initial.rules.map((r) => ({ topicId: r.topicId, type: r.type ?? "", easy: r.easy, medium: r.medium, hard: r.hard })));
  const [theoryIds, setTheoryIds] = useState<string[]>(initial.theory.questions.map((q) => q.id));
  const [answerCount, setAnswerCount] = useState(initial.theory.answerCount || 2);
  const [form, setForm] = useState({ title: initial.title, durationMinutes: String(initial.durationMinutes), instructions: initial.instructions ?? "", shuffleQuestions: initial.shuffleQuestions, shuffleOptions: initial.shuffleOptions, totalMarks: String(initial.totalMarks), printAt: initial.paper?.printAt ? toLocal(initial.paper.printAt) : "", scoresDueOn: initial.scoresDueOn ?? "" });
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [confirm, setConfirm] = useState<"publish" | "unpublish" | "delete" | null>(null);
  const [msg, setMsg] = useState<string | null>(initial.message ?? null);
  const [paperBusy, setPaperBusy] = useState(false);
  const [paperErr, setPaperErr] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const first = useRef(true);

  // autosave while the officer edits (the check comes back with every save: "enough questions?")
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!editable) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setSaved("saving");
      const body = {
        title: form.title,
        durationMinutes: Number(form.durationMinutes) || 0,
        shuffleQuestions: form.shuffleQuestions,
        shuffleOptions: form.shuffleOptions,
        instructions: form.instructions,
        ...(exam.mode === "CBT"
          ? { rules: rules.map((r) => ({ topicId: r.topicId, type: r.type || null, easy: r.easy, medium: r.medium, hard: r.hard })), theory: { questionIds: theoryIds, answerCount: Math.min(answerCount, theoryIds.length) || 1 } }
          : { totalMarks: Number(form.totalMarks) || 0, printAt: form.printAt ? new Date(form.printAt).toISOString() : null, scoresDueOn: form.scoresDueOn || null }),
      };
      const r = await act.run<Exam>("save", "PUT", `/exam/exams/${exam.id}`, body);
      if (r.ok) {
        setExam(r.data);
        setSaved("saved");
      } else setSaved("failed");
    }, 700);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules, theoryIds, answerCount, form]);

  const topics = bank?.topics ?? [];
  const inBank = (r: EditRule) => exam.rules.find((x) => x.topicId === r.topicId && (x.type ?? "") === r.type)?.inBank ?? topics.find((t) => t.id === r.topicId)?.approved ?? { easy: 0, medium: 0, hard: 0 };
  const objective = rules.reduce((a, r) => a + r.easy + r.medium + r.hard, 0);
  const localProblems = rules.flatMap((r) => {
    const have = inBank(r);
    const name = topics.find((t) => t.id === r.topicId)?.name ?? "this topic";
    return (["easy", "medium", "hard"] as const).filter((k) => r[k] > have[k]).map((k) => `The bank has only ${have[k]} ${k} ${name} questions; lower the count or add questions.`);
  });
  const unused = topics.filter((t) => !rules.some((r) => r.topicId === t.id));
  const setRule = (i: number, k: keyof EditRule, v: string | number) => setRules((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const theoryMarks = theory.find((q) => theoryIds.includes(q.id))?.marks ?? 0;
  const total = objective + theoryMarks * Math.min(answerCount, theoryIds.length);

  async function act2(kind: "publish" | "unpublish" | "delete") {
    const r = kind === "delete" ? await act.run("del", "DELETE", `/exam/exams/${exam.id}`) : await act.run<Exam>(kind, "POST", `/exam/exams/${exam.id}/${kind}`);
    setConfirm(null);
    if (!r.ok) return;
    if (kind === "delete") return router.push("/staff/exams");
    const e = r.data as Exam;
    setExam(e);
    setMsg(e.message ?? null);
    router.refresh();
  }
  async function uploadPaper(file: File) {
    setPaperBusy(true);
    setPaperErr(null);
    const up = await putFile(`/exam/exams/${exam.id}/question-paper/upload-link`, file);
    if (!up.ok) {
      setPaperBusy(false);
      return setPaperErr(up.message);
    }
    const r = await act.run<Exam>("paper", "PUT", `/exam/exams/${exam.id}/question-paper`, { key: up.key, fileName: file.name });
    setPaperBusy(false);
    if (r.ok) setExam(r.data);
  }

  const problems = exam.check.problems.length ? exam.check.problems.map((p) => p.message) : localProblems;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        {msg ? <Banner tone="success" title={msg} action={exam.status === "PUBLISHED" ? <Link href="/staff/exam-timetable">Open the exam timetable</Link> : undefined} /> : null}
        {act.error && act.busy === null && confirm === null && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
        {!editable && exam.status !== "DRAFT" ? <Banner tone="info" title={`${exam.status === "PUBLISHED" ? "Published" : exam.status === "MARKING" ? "Marking" : "Marked"} · paper version ${exam.paperVersion}`}>{exam.can.unpublish ? "Unpublish to change it (only while no candidate has this paper)." : "Candidates have this paper; it cannot change now."}</Banner> : null}
        <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5">
          <h2 className="text-h4 text-ink">Exam</h2>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_200px]">
            <TextField label="Title" value={form.title} disabled={!editable} error={act.fields.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <TextField label="Duration (minutes)" inputMode="numeric" value={form.durationMinutes} disabled={!editable} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value.replace(/[^0-9]/g, "") })} error={act.fields.durationMinutes} hint="10 to 360" />
          </div>
          <TextArea label="Instructions students see" value={form.instructions} disabled={!editable} error={act.fields.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
          {exam.mode === "CBT" ? (
            <div className="flex flex-wrap gap-x-6">
              <Checkbox label="Shuffle the questions" checked={form.shuffleQuestions} disabled={!editable} onChange={(e) => setForm({ ...form, shuffleQuestions: e.target.checked })} />
              <Checkbox label="Shuffle the options" checked={form.shuffleOptions} disabled={!editable} onChange={(e) => setForm({ ...form, shuffleOptions: e.target.checked })} />
            </div>
          ) : null}
        </section>

        {exam.mode === "CBT" ? (
          <>
            <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="flex-1 text-h4 text-ink">Section A · objective questions drawn per student</h2>
                <span className="text-body text-ink-2">{objective} per student</span>
              </div>
              <p className="text-body-sm text-ink-2">Each student gets these counts drawn from the approved questions, so papers differ. The numbers in brackets are what the bank has.</p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left">
                  <thead className="text-label-sm text-ink-2">
                    <tr>
                      <th className="py-2">Topic</th>
                      <th className="py-2">Type</th>
                      <th className="py-2">Easy</th>
                      <th className="py-2">Medium</th>
                      <th className="py-2">Hard</th>
                      <th className="py-2 text-right">Total</th>
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map((r, i) => {
                      const have = inBank(r);
                      const name = topics.find((t) => t.id === r.topicId)?.name ?? "—";
                      return (
                        <tr key={`${r.topicId}-${i}`} className="border-t border-line">
                          <td className="py-2 text-body text-ink">{name}</td>
                          <td className="py-2">
                            <span className="inline-flex">
                              {editable ? (
                                <SelectInline value={r.type} onChange={(v) => setRule(i, "type", v)} label={`Type for ${name}`} />
                              ) : (
                                <span className="text-body text-ink-2">{r.type ? r.type.replace("_", " ").toLowerCase() : "Any objective"}</span>
                              )}
                            </span>
                          </td>
                          {(["easy", "medium", "hard"] as const).map((k) => (
                            <td key={k} className="py-2">
                              <span className="flex items-center gap-1">
                                <input
                                  aria-label={`${name} ${k}`}
                                  inputMode="numeric"
                                  value={r[k]}
                                  disabled={!editable}
                                  onChange={(e) => setRule(i, k, Number(e.target.value.replace(/[^0-9]/g, "")) || 0)}
                                  className={`h-10 w-14 rounded-md border px-2 text-body outline-none focus:outline-2 focus:outline-focus ${r[k] > have[k] ? "border-2 border-danger-line" : "border-line-strong"}`}
                                />
                                <span className={`text-body-sm ${r[k] > have[k] ? "text-danger" : "text-ink-3"}`}>({have[k]})</span>
                              </span>
                            </td>
                          ))}
                          <td className="py-2 text-right font-mono text-body text-ink">{r.easy + r.medium + r.hard}</td>
                          <td className="py-2 text-right">
                            {editable ? (
                              <button type="button" aria-label={`Remove ${name}`} onClick={() => setRules((xs) => xs.filter((_, j) => j !== i))} className="flex size-10 cursor-pointer items-center justify-center rounded-md text-icon hover:bg-subtle">
                                <Icon name="delete" />
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {editable && unused.length ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-body-sm text-ink-2">Add a topic:</span>
                  {unused.map((t) => (
                    <Button key={t.id} size="sm" variant="secondary" leadingIcon="add" onClick={() => setRules((xs) => [...xs, { topicId: t.id, type: "", easy: 0, medium: 0, hard: 0 }])}>
                      {`${t.name} (${t.approved.easy + t.approved.medium + t.approved.hard})`}
                    </Button>
                  ))}
                </div>
              ) : null}
              {!rules.length ? <p className="text-body text-ink-2">No rules yet. Add a topic, then say how many easy, medium and hard questions each student gets.</p> : null}
              {act.fields.rules ? <p className="text-body-sm text-danger">{act.fields.rules}</p> : null}
            </section>
            <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
              <h2 className="text-h4 text-ink">Section B · theory (the same for everyone)</h2>
              {theory.length ? (
                <>
                  <ul className="flex flex-col gap-1">
                    {theory.map((q) => (
                      <li key={q.id}>
                        <Checkbox
                          label={`Q${q.number} · ${q.text}`}
                          hint={`${q.topic.name} · ${q.marks} marks`}
                          checked={theoryIds.includes(q.id)}
                          disabled={!editable}
                          onChange={(e) => setTheoryIds((xs) => (e.target.checked ? [...xs, q.id] : xs.filter((x) => x !== q.id)))}
                        />
                      </li>
                    ))}
                  </ul>
                  {theoryIds.length ? (
                    <div className="max-w-xs">
                      <SelectField label="Each student answers" value={String(Math.min(answerCount, theoryIds.length))} disabled={!editable} onChange={(e) => setAnswerCount(Number(e.target.value))} error={act.fields.theory}>
                        {theoryIds.map((_, i) => (
                          <option key={i} value={i + 1}>
                            {`${i + 1} of ${theoryIds.length}`}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="text-body text-ink-2">The bank has no approved theory questions. Section B is optional.</p>
              )}
            </section>
          </>
        ) : (
          <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5">
            <h2 className="text-h4 text-ink">Question paper</h2>
            {exam.paper ? (
              <p className="flex items-center gap-2 text-body text-ink">
                <Icon name="picture_as_pdf" className="text-danger" /> {exam.paper.fileName} · {(exam.paper.size / 1024).toFixed(0)} KB · uploaded by {exam.paper.uploadedBy}
              </p>
            ) : (
              <p className="text-body text-ink-2">Upload the paper as a PDF (up to 20 MB). Centre coordinators can print it from the print time; before that it is sealed.</p>
            )}
            {editable ? (
              <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md border-[1.5px] border-brand px-4 py-2 text-label text-brand hover:bg-brand-subtle">
                {paperBusy ? <Icon name="progress_activity" className="spin" /> : <Icon name="upload" />}
                {exam.paper ? "Replace the paper" : "Upload the paper (PDF)"}
                <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && uploadPaper(e.target.files[0])} />
              </label>
            ) : null}
            {paperErr ? <p className="text-body-sm text-danger">{paperErr}</p> : null}
            <div className="grid gap-3 md:grid-cols-3">
              <TextField label="Out of (marks)" inputMode="numeric" value={form.totalMarks} disabled={!editable} onChange={(e) => setForm({ ...form, totalMarks: e.target.value.replace(/[^0-9]/g, "") })} error={act.fields.totalMarks} />
              <TextField label="Centres may print from" type="datetime-local" value={form.printAt} disabled={!editable} error={act.fields.printAt} onChange={(e) => setForm({ ...form, printAt: e.target.value })} />
              <TextField label="Scores due" type="date" value={form.scoresDueOn} disabled={!editable} error={act.fields.scoresDueOn} onChange={(e) => setForm({ ...form, scoresDueOn: e.target.value })} />
            </div>
          </section>
        )}
      </div>

      <aside className="flex flex-col gap-3 xl:sticky xl:top-4">
        <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
          <div className="flex items-center gap-2">
            <h2 className="flex-1 text-h4 text-ink">Summary</h2>
            <span className={`text-body-sm ${saved === "failed" ? "text-danger" : "text-ink-3"}`} role="status">
              {saved === "saving" ? "Saving…" : saved === "saved" ? "Saved" : saved === "failed" ? "Not saved: check the fields marked in red" : ""}
            </span>
          </div>
          {exam.mode === "CBT" ? (
            <>
              <p className="text-body text-ink">{`${objective} objective per student${theoryIds.length ? ` + ${Math.min(answerCount, theoryIds.length)} of ${theoryIds.length} theory` : ""}`}</p>
              <p className="text-h2 text-ink">{total} marks</p>
              <p className="text-body-sm text-ink-2">
                {form.durationMinutes} minutes · bank {exam.bank ? `${exam.bank.label.toLowerCase()} (version ${exam.bank.version})` : "none"}
              </p>
              {problems.length ? (
                <div role="alert" className="flex flex-col gap-1 rounded-md bg-danger-subtle p-3 text-body-sm text-ink">
                  <strong>Not enough questions</strong>
                  {problems.map((p) => (
                    <span key={p}>{p}</span>
                  ))}
                </div>
              ) : objective ? (
                <p className="flex items-center gap-1 text-body-sm text-success-ink">
                  <Icon name="check_circle" size={16} /> Enough questions for every rule
                </p>
              ) : null}
              {exam.bank?.status !== "LOCKED" ? <p className="text-body-sm text-warning-ink">Lock the bank before publishing, so its questions cannot change.</p> : null}
              <ButtonLink href={`/staff/exams/${exam.id}/preview`} variant="secondary" leadingIcon="visibility">
                Preview two papers
              </ButtonLink>
            </>
          ) : (
            <p className="text-body text-ink">{`Paper · ${form.totalMarks} marks · ${form.durationMinutes} minutes`}</p>
          )}
          {exam.can.publish ? (
            <Button onClick={() => setConfirm("publish")} leadingIcon="send">
              Publish exam
            </Button>
          ) : null}
          {exam.can.unpublish ? (
            <Button variant="secondary" onClick={() => setConfirm("unpublish")}>
              Unpublish
            </Button>
          ) : null}
          {exam.status === "DRAFT" && exam.can.edit ? (
            <Button variant="ghost" leadingIcon="delete" onClick={() => setConfirm("delete")}>
              Delete draft
            </Button>
          ) : null}
        </section>
      </aside>
      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        icon={confirm === "delete" ? "delete" : "send"}
        iconClassName={confirm === "delete" ? "text-danger" : "text-brand"}
        title={confirm === "publish" ? `Publish the ${exam.course.code} exam?` : confirm === "unpublish" ? "Back to draft?" : "Delete this draft?"}
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant={confirm === "delete" ? "danger" : "primary"} loading={act.busy !== null} onClick={() => confirm && act2(confirm)}>
              {confirm === "publish" ? "Publish" : confirm === "unpublish" ? "Unpublish" : "Delete"}
            </Button>
          </>
        }
      >
        {confirm === "publish" ? (exam.mode === "CBT" ? "Publishing keeps a copy of the questions every paper can use. Then put it on the exam timetable." : "The lecturer is emailed that scores are due. Then put it on the exam timetable.") : confirm === "unpublish" ? "Only possible while no candidate has a paper." : "The exam and its rules are removed."}
        {act.error && confirm ? <p className="mt-2 text-body-sm text-danger">{act.error.message}</p> : null}
      </Dialog>
    </div>
  );
}

function SelectInline({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <SelectField label={<span className="sr-only">{label}</span>} value={value} onChange={(e) => onChange(e.target.value)} className="w-44">
      <option value="">Any objective</option>
      <option value="SINGLE">Single answer</option>
      <option value="MULTIPLE">Several answers</option>
      <option value="TRUE_FALSE">True or false</option>
    </SelectField>
  );
}

/** An instant as the value of a datetime-local box (this computer's clock, as the box reads it back). */
function toLocal(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

