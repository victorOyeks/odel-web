"use client";

// XO-09 remind the lecturer; LX-01 complete marking; LX-02 theory marking (anonymous, per question, guide points, private
// comment, next script); LX-03 … LX-04e paper scores (download the sheet, upload, row report, fix or skip, registered but
// missing decisions, typed scores, confirm).
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { ScoreBatch, Script } from "@/lib/types-b5";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { InlineSelect, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/text-field";
import { putFile } from "./upload";

export function RemindButton({ examId }: { examId: string }) {
  const act = useAction();
  const [msg, setMsg] = useState<string | null>(null);
  if (msg) return <span className="text-body-sm text-success-ink">{msg}</span>;
  return (
    <span className="flex flex-col items-end">
      <Button
        size="sm"
        variant="ghost"
        loading={act.busy === "r"}
        onClick={async () => {
          const r = await act.run<{ message: string }>("r", "POST", `/exam/exams/${examId}/remind`);
          if (r.ok) setMsg(r.data.message);
        }}
      >
        Remind
      </Button>
      {act.error ? <span className="text-body-sm text-danger">{act.error.message}</span> : null}
    </span>
  );
}

export function CompleteMarking({ examId, can, label }: { examId: string; can: boolean; label: string }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button disabled={!can} onClick={() => setOpen(true)} leadingIcon="task_alt">
        {label}
      </Button>
      {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        icon="task_alt"
        iconClassName="text-brand"
        title="Submit the scores?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Not yet
            </Button>
            <Button
              loading={act.busy === "c"}
              onClick={async () => {
                const r = await act.run("c", "POST", `/exam/exams/${examId}/marking/complete`);
                setOpen(false);
                if (r.ok) router.refresh();
              }}
            >
              Submit scores
            </Button>
          </>
        }
      >
        Marks can no longer change. The exam officer is told, names show from now on, and the scores go to the lecturer&apos;s result sheet under Results.
      </Dialog>
    </>
  );
}

/** LX-02 one theory answer with the guide; marks per point add up; next script. */
export function MarkScript({ examId, initial }: { examId: string; initial: Script }) {
  const router = useRouter();
  const act = useAction();
  const [s, setS] = useState(initial);
  const guide = s.question.markingGuide ?? [];
  const [points, setPoints] = useState<string[]>(guide.map((_, i) => String(s.mark?.points?.[i] ?? "")));
  const [marks, setMarks] = useState(s.mark ? String(s.mark.marks) : "");
  const [comment, setComment] = useState(s.mark?.comment ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const sum = points.reduce((a, p) => a + (Number(p) || 0), 0);
  const total = guide.length ? sum : Number(marks) || 0;
  const load = (x: Script) => {
    setS(x);
    setPoints((x.question.markingGuide ?? []).map((_, i) => String(x.mark?.points?.[i] ?? "")));
    setMarks(x.mark ? String(x.mark.marks) : "");
    setComment(x.mark?.comment ?? "");
    router.replace(`/staff/marking/${examId}/questions/${x.question.id}?script=${x.submissionId}`, { scroll: false });
  };
  async function save(goNext: boolean) {
    const body = { marks: total, points: guide.length ? points.map((p) => Number(p) || 0) : null, comment: comment || null };
    const r = await act.run<{ script: Script; next: Script | null }>("save", "PUT", `/exam/exams/${examId}/marking/questions/${s.question.id}/scripts/${s.submissionId}`, body);
    if (!r.ok) return;
    setMsg(`${s.candidate}: ${total} / ${s.question.marks} saved`);
    if (goNext && r.data.next) load(r.data.next);
    else {
      setS(r.data.script);
      if (goNext) setMsg(`Every answer to Q${s.question.number} is marked.`);
    }
  }
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
      <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex-1 text-h4 text-ink">{`Candidate ${s.candidate}`}</h2>
          <span className="text-body-sm text-ink-2">Names are hidden until marking is complete</span>
        </div>
        <p className="text-body text-ink-2">{s.question.text}</p>
        <p className="text-overline text-ink-3 uppercase">{`Candidate's answer · ${s.wordCount} words`}</p>
        <div className="max-h-[55vh] overflow-y-auto rounded-md bg-subtle p-4 text-body-lg whitespace-pre-wrap text-ink">{s.answer}</div>
      </section>
      <aside className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5 xl:sticky xl:top-4">
        <h2 className="text-h4 text-ink">Marking guide</h2>
        {msg ? <Banner tone="success" title={msg} /> : null}
        {act.error ? <Banner tone="danger" title={act.fields.marks ?? act.fields.points ?? act.error.message ?? "That did not save."} /> : null}
        {guide.length ? (
          <ul className="flex flex-col gap-2">
            {guide.map((p, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="flex-1 text-body text-ink">{`${p.point} (${p.marks})`}</span>
                <input
                  aria-label={`${p.point}, out of ${p.marks}`}
                  inputMode="decimal"
                  value={points[i]}
                  onChange={(e) => setPoints((xs) => xs.map((x, j) => (j === i ? e.target.value.replace(/[^0-9.]/g, "") : x)))}
                  className={`h-10 w-16 rounded-md border px-2 text-right text-body outline-none focus:outline-2 focus:outline-focus ${Number(points[i]) > p.marks ? "border-2 border-danger-line" : "border-line-strong"}`}
                />
              </li>
            ))}
          </ul>
        ) : (
          <TextField label={`Marks (out of ${s.question.marks})`} inputMode="decimal" value={marks} onChange={(e) => setMarks(e.target.value.replace(/[^0-9.]/g, ""))} />
        )}
        <p className="flex items-center justify-between border-t border-line pt-2 text-label-lg text-ink">
          <span>Total</span>
          <span className="font-mono">{`${total} / ${s.question.marks}`}</span>
        </p>
        <TextArea label="Private comment (markers only)" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} />
        <div className="flex flex-wrap gap-2">
          <Button loading={act.busy === "save"} onClick={() => save(true)}>
            Save and next script
          </Button>
          <Button variant="ghost" onClick={() => save(false)}>
            Save
          </Button>
        </div>
        <p className="text-body-sm text-ink-2">{`Script ${s.position} of ${s.of}. Halves allowed (9.5).`}</p>
      </aside>
    </div>
  );
}

/** LX-03 … LX-04e */
export function PaperScores({ examId, code, max, registered }: { examId: string; code: string; max: number; registered: number }) {
  const router = useRouter();
  const act = useAction();
  const [batch, setBatch] = useState<ScoreBatch | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [fixing, setFixing] = useState<number | null>(null);
  const [fix, setFix] = useState({ matricNumber: "", score: "" });
  const [typed, setTyped] = useState(false);
  const [rows, setRows] = useState([{ matricNumber: "", score: "" }]);
  async function upload(file: File) {
    setBusy(true);
    setError(null);
    const up = await putFile(`/exam/exams/${examId}/scores/upload-link`, file);
    if (!up.ok) {
      setBusy(false);
      return setError(up.message);
    }
    const r = await act.run<ScoreBatch>("check", "POST", `/exam/exams/${examId}/scores/check`, { key: up.key, fileName: file.name });
    setBusy(false);
    if (r.ok) setBatch(r.data);
    else setError(r.error.fields?.file ?? r.error.message ?? "We could not check the sheet.");
  }
  const call = async (key: string, method: "PUT" | "POST", path: string, body?: unknown) => {
    const r = await act.run<ScoreBatch>(key, method, `/exam/exams/${examId}/scores/batches/${batch!.id}${path}`, body);
    if (r.ok) setBatch(r.data);
    return r.ok;
  };
  if (done)
    return (
      <Banner tone="success" title={done} action={<Link href={`/staff/marking/${examId}`}>Back to marking</Link>}>
        Submit the scores from the marking page when every student has a result.
      </Banner>
    );
  if (!batch)
    return (
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5">
          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line-strong p-6 text-center hover:bg-subtle">
            {busy ? <Icon name="progress_activity" className="spin" size={32} /> : <Icon name="upload_file" size={32} className="text-icon-2" />}
            <span className="text-label-lg text-ink">Choose the filled score sheet</span>
            <span className="text-body-sm text-ink-2">Use the downloaded sheet: matric number, name, score. Excel or CSV, up to 5 MB. Write ABS for an absent student.</span>
            <input type="file" accept=".csv,.xlsx" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
          {error ? <Banner tone="danger" title={error} /> : null}
          <div className="flex flex-wrap gap-3">
            <a href={`/api/v1/exam/exams/${examId}/score-sheet.csv`} className="inline-flex h-12 items-center gap-2 rounded-md border-[1.5px] border-brand px-4 text-label text-brand hover:bg-brand-subtle md:h-10">
              <Icon name="download" /> Download the sheet ({registered} students)
            </a>
            <Button variant="ghost" onClick={() => setTyped((x) => !x)}>
              {typed ? "Hide typing" : "Type a few scores instead"}
            </Button>
          </div>
          {typed ? (
            <div className="flex flex-col gap-2 rounded-md border border-line p-3">
              {rows.map((r, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_120px] gap-2">
                  <TextField label="Matric number" value={r.matricNumber} onChange={(e) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, matricNumber: e.target.value.toUpperCase() } : x)))} />
                  <TextField label={`Score / ${max}`} value={r.score} onChange={(e) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, score: e.target.value } : x)))} hint="or ABS" />
                </div>
              ))}
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" leadingIcon="add" onClick={() => setRows((xs) => [...xs, { matricNumber: "", score: "" }])}>
                  Add a row
                </Button>
                <Button
                  size="sm"
                  loading={act.busy === "typed"}
                  onClick={async () => {
                    const r = await act.run<ScoreBatch>("typed", "POST", `/exam/exams/${examId}/scores/check`, { centreId: null, rows: rows.filter((x) => x.matricNumber).map((x) => ({ matricNumber: x.matricNumber, score: /^abs/i.test(x.score) ? null : Number(x.score), absent: /^abs/i.test(x.score) })) });
                    if (r.ok) setBatch(r.data);
                  }}
                >
                  Check and add
                </Button>
              </div>
            </div>
          ) : null}
        </div>
        <aside className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-5 text-body text-ink-2">
          <h2 className="text-h4 text-ink">Before you upload</h2>
          <p>Nothing is saved until you confirm the report.</p>
          <p>{`Scores are out of ${max}. Anything above ${max}, a matric number that is not registered for ${code}, or the same student twice is listed to fix.`}</p>
          <p>Registered students with no score are listed: choose absent (counts as 0), incomplete (waits for a change request) or type a score.</p>
        </aside>
      </section>
    );
  const bad = batch.rows.filter((r) => r.status === "NEEDS_FIXING");
  const ready = batch.rows.filter((r) => r.status === "READY");
  const undecided = batch.missing.filter((m) => !m.decision).length;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Rows in file", batch.rowsInFile, ""],
          ["Ready", batch.ready, "text-success-ink"],
          ["Need fixing", batch.needFixing, batch.needFixing ? "text-danger" : ""],
          ["Registered but missing", batch.missingCount, batch.missingCount ? "text-warning-ink" : ""],
        ].map(([k, v, tone]) => (
          <div key={k as string} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className={`text-h2 ${tone || "text-ink"}`}>{Number(v).toLocaleString("en-NG")}</span>
          </div>
        ))}
      </div>
      <p className="text-body text-ink-2">{batch.message}</p>
      {act.error ? <Banner tone="danger" title={act.fields.score ?? act.error.message ?? "That did not work."} /> : null}
      {bad.length ? (
        <section className="flex flex-col rounded-lg border border-line bg-surface">
          <h2 className="border-b border-line px-4 py-3 text-h4 text-ink">{`Rows with errors (${bad.length})`}</h2>
          <ul>
            {bad.map((r) => (
              <li key={r.row} className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-0">
                <div className="flex flex-col gap-1 md:flex-row md:items-center md:gap-3">
                  <span className="w-16 font-mono text-label text-ink-2">{`Row ${r.row}`}</span>
                  <span className="font-mono text-body text-ink">{r.matricNumber}</span>
                  <span className="text-body text-ink">{r.absent ? "ABS" : (r.score ?? "—")}</span>
                  <span className="flex-1 text-body-sm text-danger">{r.problems.join(" · ")}</span>
                  <span className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => (setFixing(r.row), setFix({ matricNumber: r.matricNumber, score: r.score == null ? "" : String(r.score) }))}>
                      Fix
                    </Button>
                    <Button size="sm" variant="ghost" loading={act.busy === `skip-${r.row}`} onClick={() => call(`skip-${r.row}`, "POST", `/rows/${r.row}/skip`)}>
                      Skip
                    </Button>
                  </span>
                </div>
                {fixing === r.row ? (
                  <form
                    className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px_auto] sm:items-end"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await call(`fix-${r.row}`, "PUT", `/rows/${r.row}`, { matricNumber: fix.matricNumber, score: /^abs/i.test(fix.score) ? null : Number(fix.score), absent: /^abs/i.test(fix.score) })) setFixing(null);
                    }}
                  >
                    <TextField label="Matric number" value={fix.matricNumber} onChange={(e) => setFix({ ...fix, matricNumber: e.target.value.toUpperCase() })} />
                    <TextField label={`Score / ${max}`} value={fix.score} onChange={(e) => setFix({ ...fix, score: e.target.value })} />
                    <Button type="submit" loading={act.busy === `fix-${r.row}`}>
                      Check again
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {batch.missing.length ? (
        <section className="flex flex-col rounded-lg border border-line bg-surface">
          <h2 className="border-b border-line px-4 py-3 text-h4 text-ink">{`${batch.missing.length} registered student${batch.missing.length === 1 ? " has" : "s have"} no score`}</h2>
          <ul>
            {batch.missing.map((m) => (
              <li key={m.studentId} className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-0 md:flex-row md:items-center md:gap-3">
                <span className="flex flex-1 flex-col">
                  <span className="text-body text-ink">{`${m.fullName} · ${m.centre ?? ""}`}</span>
                  <span className="font-mono text-body-sm text-ink-2">{m.matricNumber}</span>
                </span>
                <span className="rounded-md border border-line-strong px-3 py-2 text-body">
                  <InlineSelect
                    label={`Decision for ${m.fullName}`}
                    value={m.decision ?? ""}
                    onChange={(d) => {
                      if (d === "SCORE") return void call(`m-${m.studentId}`, "PUT", `/missing/${m.studentId}`, { decision: "SCORE", score: 0 });
                      if (d) void call(`m-${m.studentId}`, "PUT", `/missing/${m.studentId}`, { decision: d, score: null });
                    }}
                  >
                    <option value="">Choose…</option>
                    <option value="ABSENT">Absent (0)</option>
                    <option value="INCOMPLETE">Incomplete</option>
                    <option value="SCORE">Type a score</option>
                  </InlineSelect>
                </span>
                {m.decision === "SCORE" ? (
                  <input
                    aria-label={`Score for ${m.fullName}`}
                    inputMode="decimal"
                    defaultValue={m.score ?? ""}
                    onBlur={(e) => void call(`m-${m.studentId}`, "PUT", `/missing/${m.studentId}`, { decision: "SCORE", score: Number(e.target.value) })}
                    className="h-10 w-20 rounded-md border border-line-strong px-2 text-body"
                  />
                ) : null}
                {m.decision ? <Badge tone={m.decision === "ABSENT" ? "neutral" : m.decision === "INCOMPLETE" ? "warning" : "success"}>{m.decision === "ABSENT" ? "Absent" : m.decision === "INCOMPLETE" ? "Incomplete" : `Score ${m.score ?? 0}`}</Badge> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          loading={act.busy === "confirm"}
          disabled={undecided > 0 || batch.status === "CONFIRMED"}
          onClick={async () => {
            const r = await act.run<{ message: string }>("confirm", "POST", `/exam/exams/${examId}/scores/batches/${batch.id}/confirm`);
            if (r.ok) {
              setDone(r.data.message);
              router.refresh();
            }
          }}
        >
          {`Add ${ready.length} score${ready.length === 1 ? "" : "s"}`}
        </Button>
        {undecided ? <span className="text-body-sm text-warning-ink">{`Choose absent, incomplete or a score for ${undecided} student${undecided === 1 ? "" : "s"} first.`}</span> : null}
        <Button variant="ghost" onClick={() => setBatch(null)}>
          Upload another sheet
        </Button>
      </div>
    </>
  );
}
