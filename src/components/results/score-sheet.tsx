"use client";

// RS-02 score sheet (exam from B5 read-only, coursework typed or uploaded with a row report), RS-02b missing scores, RS-02c
// absent or incomplete, live totals and grades, RS-03 preview, RS-04 submit with a confirm (then locked), RS-05/05b submitted and
// its timeline, RS-06/06b/06c returned: fix, answer, resubmit; RS-07 request a change after submitting; RS-08b approve or return.
import { useMemo, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/cn";
import { formatShort } from "@/lib/format";
import type { CaCheck, Change, Sheet, SheetRow } from "@/lib/types-b6";
import { GRADE_TONE, preview, sc, SHEET_TONE, totalGrade } from "@/lib/b6";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { putFile } from "@/components/exams/upload";
import { ApproveSheet, ReturnSheets } from "./approvals";

const SIZE = 25;
const half = (v: string) => /^\d{1,3}(\.5|\.0)?$/.test(v.trim());

export function ScoreSheet({ initial, nextStep }: { initial: Sheet; nextStep: string }) {
  const [s, setS] = useState(initial);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<SheetRow | null>(null);
  const [changing, setChanging] = useState<SheetRow | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const editable = s.can.edit;
  const undecided = s.rows.filter((r) => r.missing.length && !r.decision);

  const reload = async () => {
    const r = await api<Sheet>("GET", `/results/sheets/${s.id}`);
    if (r.ok) setS(r.data);
  };
  // RS-06b: the server marks rows changed since the last return (`changed` with `was`, old → new), for her and for every approver.
  const savedRow = reload;

  const needle = q.trim().toLowerCase();
  const rows = useMemo(() => s.rows.filter((r) => (!onlyMissing || r.missing.length) && (!needle || `${r.fullName} ${r.matricNumber} ${r.centre ?? ""}`.toLowerCase().includes(needle))), [s.rows, onlyMissing, needle]);
  const pages = Math.max(1, Math.ceil(rows.length / SIZE));
  const p = Math.min(page, pages - 1);
  const shown = rows.slice(p * SIZE, p * SIZE + SIZE);
  const st = s.stats;
  const maxCount = Math.max(1, ...st.grades.map((g) => g.count));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={SHEET_TONE[s.status]}>{s.statusLabel}</Badge>
        <span className="text-body text-ink-2">{`${s.weights.label} · CA ${(s.caSourceLabel ?? (s.caSource === "UPLOADED" ? "Uploaded" : s.caSource === "COURSEWORK" ? "From assessments" : "Typed")).toLowerCase()} · exam from the exam marking (CBT or paper)`}</span>
      </div>
      {s.caSource === "COURSEWORK" ? <CourseworkSource sheet={s} editable={editable} onChanged={(next) => { setS(next); setNotice("Coursework source changed to Typed: you can type or upload coursework here now."); }} /> : null}
      {s.status === "RETURNED" && s.returned ? (
        <Banner tone="danger" title={`Returned by ${s.returned.by} (${s.returned.stepLabel}) · ${formatShort(s.returned.at)}`}>
          <p className="whitespace-pre-wrap">{s.returned.comment}</p>
          <p className="mt-1">Fix the scores below, answer when you resubmit, and it climbs again from the HOD.</p>
        </Banner>
      ) : null}
      {!editable && (s.status === "SUBMITTED" || s.status === "APPROVED" || s.status === "PUBLISHED") ? (
        <Banner tone="info" icon="lock" title={`${s.statusLabel} · the sheet is locked`}>
          {s.can.requestChange ? "To correct a score now, use Request a change on that student's row: the HOD approves and the ODeL director signs off." : "Scores change after submission only through a change request from the lecturer."}
        </Banner>
      ) : null}
      {notice ? <Banner tone="success" title={notice} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Students", String(st.students), `${s.rows.filter((r) => r.ca != null).length} coursework · ${s.rows.filter((r) => r.exam != null).length} exam in`],
          ["Graded", String(st.complete), st.average != null ? `average ${st.average}` : "no grades yet"],
          ["Missing", String(st.missing), st.missing ? "decide each before you submit" : "nothing missing"],
          ["Pass rate", st.passRate != null ? `${st.passRate}%` : "—", st.label],
        ].map(([k, v, sub]) => (
          <div key={k} className={cn("flex flex-col gap-1 rounded-lg border bg-surface p-4", k === "Missing" && st.missing ? "border-danger-line" : "border-line")}>
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{v}</span>
            <span className="text-body-sm text-ink-2">{sub}</span>
          </div>
        ))}
      </div>

      {undecided.length && editable ? (
        <section aria-labelledby="missing-h" className="flex flex-col gap-3 rounded-lg border-2 border-danger-line bg-surface p-4 sm:p-5">
          <h2 id="missing-h" className="text-h4 text-ink">{`Missing scores (${undecided.length})`}</h2>
          <p className="text-body text-ink-2">A missing score is never counted as zero. Enter it, or choose Absent (0 for the missing part) or Incomplete (grade I, not counted in GPA). If the score arrives before the HOD approves, the HOD returns the sheet to you; after that, use a change request.</p>
          <ul className="flex flex-col divide-y divide-line">
            {undecided.map((r) => (
              <li key={r.studentId} className="flex flex-wrap items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="text-label text-ink">{r.fullName}</span> <span className="font-mono text-body-sm text-ink-2">{r.matricNumber}</span>
                  <span className="block text-body-sm text-danger">{r.flag}</span>
                </span>
                {r.examStatus === "HELD" ? (
                  <Badge tone="warning">Waits for the proctoring review</Badge>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setDeciding(r)}>
                    {`Decide for ${r.fullName.split(" ")[0]}`}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Scores" className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <label className="relative flex w-full items-center sm:max-w-xs">
            <span className="sr-only">Search students on this sheet</span>
            <Icon name="search" className="pointer-events-none absolute left-3 text-icon-2" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
              placeholder="Name, matric number or centre"
              className="h-12 w-full rounded-full border border-transparent bg-subtle pr-4 pl-10 text-body-lg text-ink outline-none placeholder:text-ink-3 focus:border-focus md:h-10 md:text-body"
            />
          </label>
          <Checkbox label="Only rows with something missing" checked={onlyMissing} onChange={(e) => { setOnlyMissing(e.target.checked); setPage(0); }} />
          <span className="flex-1" />
          {editable && s.caSource !== "COURSEWORK" ? (
            <>
              <a href={`/api/v1/results/sheets/${s.id}/ca/template.csv`} className="inline-flex min-h-12 items-center gap-1 px-2 text-label text-brand hover:underline md:min-h-0">
                <Icon name="download" size={20} /> Coursework template
              </a>
              <Button size="sm" variant="secondary" leadingIcon="upload_file" onClick={() => setUploadOpen(true)}>
                Upload coursework
              </Button>
            </>
          ) : null}
        </div>
        <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">{`${s.course.code} scores`}</caption>
            <thead className="bg-subtle text-label-sm text-ink-2">
              <tr>
                {["Matric number", "Student", "Centre", `CA / ${s.weights.ca}`, `Exam / ${s.weights.exam}`, "Total", "Grade", ""].map((h, i) => (
                  <th key={i} scope="col" className={cn("h-10 px-3 font-semibold", i >= 3 && i <= 5 && "text-right")}>
                    {h || <span className="sr-only">Notes</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <RowLine key={r.studentId} sheet={s} r={r} editable={editable} onSaved={savedRow} onDecide={() => setDeciding(r)} onChange={() => setChanging(r)} />
              ))}
            </tbody>
          </table>
        </div>
        <ul className="flex flex-col gap-3 md:hidden" aria-label={`${s.course.code} scores`}>
          {shown.map((r) => (
            <RowCard key={r.studentId} sheet={s} r={r} editable={editable} onSaved={savedRow} onDecide={() => setDeciding(r)} onChange={() => setChanging(r)} />
          ))}
        </ul>
        {!rows.length ? <p className="rounded-lg border border-line bg-surface p-4 text-body text-ink-2">No student matches. Clear the search to see everyone.</p> : null}
        <nav aria-label="Pages" className="flex flex-col gap-2 text-body text-ink-2 sm:flex-row sm:items-center sm:justify-between">
          <p>{`Showing ${rows.length ? p * SIZE + 1 : 0}–${Math.min(rows.length, (p + 1) * SIZE)} of ${rows.length} students`}</p>
          {pages > 1 ? (
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" leadingIcon="chevron_left" disabled={p === 0} onClick={() => setPage(p - 1)}>
                Previous
              </Button>
              <span aria-current="page">{`Page ${p + 1} of ${pages}`}</span>
              <Button size="sm" variant="ghost" trailingIcon="chevron_right" disabled={p + 1 >= pages} onClick={() => setPage(p + 1)}>
                Next
              </Button>
            </div>
          ) : null}
        </nav>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="spread-h" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
          <h2 id="spread-h" className="text-h4 text-ink">Grade spread</h2>
          <ul className="flex flex-col gap-2">
            {st.grades.map((g) => (
              <li key={g.grade} className="flex items-center gap-3">
                <span className="w-6 font-mono text-label text-ink">{g.grade}</span>
                <span className="h-3 flex-1 rounded-full bg-subtle">
                  <span className={cn("block h-3 rounded-full", g.grade === "F" ? "bg-danger" : g.grade === "I" ? "bg-ink-3" : "bg-brand")} style={{ width: `${(g.count / maxCount) * 100}%` }} />
                </span>
                <span className="w-10 text-right font-mono text-body text-ink">{g.count}</span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="tl-h" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
          <h2 id="tl-h" className="text-h4 text-ink">Timeline</h2>
          {s.timeline.length ? (
            <ol className="flex flex-col gap-3">
              {s.timeline.map((e, i) => (
                <li key={i} className="flex gap-3">
                  <Icon name={e.action.includes("RETURN") || e.action === "SENATE_NOT_APPROVED" ? "undo" : e.action === "PUBLISHED" ? "campaign" : "check_circle"} size={20} className={e.action.includes("RETURN") || e.action === "SENATE_NOT_APPROVED" ? "text-danger" : "text-success"} />
                  <div className="flex flex-col gap-1">
                    <span className="text-body text-ink">{e.label}</span>
                    {e.comment ? <span className="rounded-md bg-subtle px-3 py-2 text-body-sm whitespace-pre-wrap text-ink-2">{e.comment}</span> : null}
                    {e.answer ? <span className="rounded-md bg-brand-subtle px-3 py-2 text-body-sm whitespace-pre-wrap text-ink">{`Answer: ${e.answer}`}</span> : null}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-body text-ink-2">Nothing yet. When you submit, each step shows here with who acted and when.</p>
          )}
        </section>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t border-line bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-end md:-mx-8 md:px-8">
        {editable ? (
          <>
            <span className="text-body text-ink-2 sm:mr-auto">{undecided.length ? `${undecided.length} missing: decide each before you submit` : "Every row has a grade or a decision."}</span>
            <Button leadingIcon="send" onClick={() => setSubmitOpen(true)}>
              {s.status === "RETURNED" ? "Preview and resubmit" : "Preview and submit"}
            </Button>
          </>
        ) : null}
        {s.can.approve ? (
          <>
            <span className="text-body text-ink-2 sm:mr-auto">{`${s.statusLabel}: your step. Approve it, or return it to ${s.lecturer?.fullName ?? "the lecturer"} with a comment.`}</span>
            <ReturnSheets single sheets={[{ id: s.id, code: s.course.code, lecturer: s.lecturer?.fullName }]} />
            <ApproveSheet sheetId={s.id} code={s.course.code} next={nextStep} />
          </>
        ) : null}
      </div>

      {deciding ? (
        <DecidePanel
          sheet={s}
          r={deciding}
          onClose={() => setDeciding(null)}
          onDone={async (msg) => {
            setDeciding(null);
            setNotice(msg);
            await savedRow();
          }}
        />
      ) : null}
      {changing ? <ChangePanel sheet={s} r={changing} onClose={() => setChanging(null)} onDone={(msg) => { setChanging(null); setNotice(msg); }} /> : null}
      <SubmitPanel open={submitOpen} sheet={s} onClose={() => setSubmitOpen(false)} onDone={(x, msg) => { setSubmitOpen(false); setS(x); setNotice(msg); }} />
      <UploadPanel open={uploadOpen} sheet={s} onClose={() => setUploadOpen(false)} onDone={(x, msg) => { setUploadOpen(false); setS(x); setNotice(msg); }} />
    </div>
  );
}

/** One score input that saves when it loses focus (Enter too); the total and grade update as she types. */
function useScore(sheet: Sheet, r: SheetRow, part: "ca" | "exam", onSaved: () => Promise<void>) {
  const act = useAction();
  const [v, setV] = useState(r[part] != null ? String(r[part]) : "");
  const [seen, setSeen] = useState(r[part]);
  if (seen !== r[part]) {
    setSeen(r[part]);
    setV(r[part] != null ? String(r[part]) : "");
  }
  const max = part === "ca" ? sheet.weights.ca : sheet.weights.exam;
  const bad = v.trim() !== "" && (!half(v) || Number(v) > max);
  async function save() {
    const now = v.trim() === "" ? null : Number(v);
    if (bad || now === (r[part] ?? null)) return;
    const res = await act.run("s", "PUT", `/results/sheets/${sheet.id}/rows/${r.studentId}`, { [part]: now });
    if (res.ok) await onSaved();
  }
  const error = bad ? `${part === "ca" ? "Coursework" : "Exam"} is out of ${max}: enter 0 to ${max} (halves allowed).` : act.fields[part] ?? (act.error && !act.fields[part] ? act.error.message : undefined);
  return { v, setV, save, error, busy: act.busy === "s", value: v.trim() === "" ? null : Number(v) };
}

function ScoreInput({ label, h, compact }: { label: string; h: ReturnType<typeof useScore>; compact?: boolean }) {
  return (
    <span className={cn("inline-flex flex-col items-end gap-0.5", compact && "items-start")}>
      <input
        aria-label={label}
        inputMode="decimal"
        value={h.v}
        onChange={(e) => h.setV(e.target.value.replace(/[^0-9.]/g, ""))}
        onBlur={() => void h.save()}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        aria-invalid={h.error ? true : undefined}
        className={cn("h-12 w-20 rounded-md border bg-surface px-2 text-right font-mono text-body text-ink outline-none focus:outline-2 focus:outline-focus md:h-9", h.error ? "border-2 border-danger-line" : "border-line-strong", h.busy && "opacity-60")}
      />
      {h.error ? <span className="max-w-[220px] text-right text-body-sm text-danger">{h.error}</span> : null}
    </span>
  );
}

function useRowBits(sheet: Sheet, r: SheetRow, editable: boolean, onSaved: () => Promise<void>) {
  const ca = useScore(sheet, r, "ca", onSaved);
  const ex = useScore(sheet, r, "exam", onSaved);
  const examLocked = r.examSource === "EXAM";
  const live = editable ? preview(ca.value, ex.value) : null;
  const total = live ? live.total : r.total;
  const grade = live ? live.grade : r.grade;
  return { ca, ex, examLocked, total, grade };
}

/** "21 · 48 → 69 B": the row at the last return, for the Changed note (RS-06b). */
export function wasText(r: SheetRow) {
  const w = r.was;
  if (!w) return null;
  const old = w.decision === "INCOMPLETE" ? "Incomplete" : `${w.total ?? "—"} ${w.grade ?? ""}`.trim() + (w.decision === "ABSENT" ? " (absent)" : "");
  const now = r.decision === "INCOMPLETE" ? "Incomplete" : `${r.total ?? "—"} ${r.grade ?? ""}`.trim();
  return `CA ${sc(w.ca)} · exam ${sc(w.exam)} · ${old} → ${now}`;
}

function Notes({ r, editable, sheet, onDecide, onChange }: { r: SheetRow; editable: boolean; sheet: Sheet; onDecide: () => void; onChange: () => void }) {
  const was = wasText(r);
  return (
    <span className="flex flex-wrap items-center justify-end gap-2">
      {r.changed ? <Badge tone="info">{was ? "Changed since the return" : "Changed"}</Badge> : null}
      {was ? <span className="font-mono text-body-sm text-ink-2" title="Before → now">{`was ${was}`}</span> : null}
      {r.decision === "INCOMPLETE" ? <Badge tone="neutral">Incomplete</Badge> : null}
      {r.decision === "ABSENT" ? <Badge tone="warning">Absent</Badge> : null}
      {r.flag && !r.decision ? <span className="text-body-sm text-danger">{r.flag}</span> : null}
      {editable && r.missing.length && r.examStatus !== "HELD" ? (
        <Button size="sm" variant="ghost" onClick={onDecide}>
          {r.decision ? "Change" : "Decide"}
        </Button>
      ) : null}
      {sheet.can.requestChange ? (
        <Button size="sm" variant="ghost" onClick={onChange}>
          Request a change
        </Button>
      ) : null}
    </span>
  );
}

function RowLine({ sheet, r, editable, onSaved, onDecide, onChange }: { sheet: Sheet; r: SheetRow; editable: boolean; onSaved: () => Promise<void>; onDecide: () => void; onChange: () => void }) {
  const b = useRowBits(sheet, r, editable, onSaved);
  return (
    <tr className={cn("border-t border-line", r.missing.length > 0 && !r.decision && "bg-danger-subtle/40")}>
      <th scope="row" className="px-3 py-2 font-mono text-body font-normal whitespace-nowrap text-ink">
        {r.matricNumber}
      </th>
      <td className="px-3 py-2 text-body text-ink">{r.fullName}</td>
      <td className="px-3 py-2 text-body text-ink-2">{r.centre ?? "—"}</td>
      <td className="px-3 py-2 text-right">{editable && sheet.caSource !== "COURSEWORK" ? <ScoreInput label={`Coursework for ${r.fullName}`} h={b.ca} /> : <span className="font-mono text-body">{sc(r.ca)}</span>}</td>
      <td className="px-3 py-2 text-right">
        {editable && !b.examLocked ? (
          <ScoreInput label={`Exam for ${r.fullName}`} h={b.ex} />
        ) : (
          <span className="inline-flex items-center gap-1 font-mono text-body" title={b.examLocked ? "From the exam marking: the exam officer corrects it there" : undefined}>
            {r.examStatus === "HELD" ? <Badge tone="warning">Held</Badge> : sc(r.exam)}
            {b.examLocked && editable ? <Icon name="lock" size={16} className="text-icon-2" /> : null}
            {r.examSource === "TYPED" ? <span className="text-body-sm text-ink-2">typed</span> : null}
          </span>
        )}
      </td>
      <td className="px-3 py-2 text-right font-mono text-body text-ink">{sc(b.total)}</td>
      <td className="px-3 py-2">{b.grade ? <Badge tone={GRADE_TONE(b.grade)}>{b.grade}</Badge> : <Badge tone="warning">Pending</Badge>}</td>
      <td className="px-3 py-2">
        <Notes r={r} editable={editable} sheet={sheet} onDecide={onDecide} onChange={onChange} />
      </td>
    </tr>
  );
}

function RowCard({ sheet, r, editable, onSaved, onDecide, onChange }: { sheet: Sheet; r: SheetRow; editable: boolean; onSaved: () => Promise<void>; onDecide: () => void; onChange: () => void }) {
  const b = useRowBits(sheet, r, editable, onSaved);
  return (
    <li className={cn("flex flex-col gap-2 rounded-lg border bg-surface p-4", r.missing.length && !r.decision ? "border-danger-line" : "border-line")}>
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1">
          <span className="block text-label-lg text-ink">{r.fullName}</span>
          <span className="font-mono text-body-sm text-ink-2">{r.matricNumber}</span> <span className="text-body-sm text-ink-2">· {r.centre}</span>
        </span>
        {b.grade ? <Badge tone={GRADE_TONE(b.grade)}>{`${b.total ?? ""} ${b.grade}`.trim()}</Badge> : <Badge tone="warning">Pending</Badge>}
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <span className="flex flex-col gap-1">
          <span className="text-body-sm text-ink-2">{`CA / ${sheet.weights.ca}`}</span>
          {editable && sheet.caSource !== "COURSEWORK" ? <ScoreInput compact label={`Coursework for ${r.fullName}`} h={b.ca} /> : <span className="font-mono text-body">{`${sc(r.ca)}${sheet.caSource === "COURSEWORK" ? " · from assessments" : ""}`}</span>}
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-body-sm text-ink-2">{`Exam / ${sheet.weights.exam}`}</span>
          {editable && !b.examLocked ? <ScoreInput compact label={`Exam for ${r.fullName}`} h={b.ex} /> : <span className="font-mono text-body">{r.examStatus === "HELD" ? "Held for a proctoring review" : `${sc(r.exam)}${b.examLocked ? " · from the marking" : r.examSource === "TYPED" ? " · typed" : ""}`}</span>}
        </span>
      </div>
      <Notes r={r} editable={editable} sheet={sheet} onDecide={onDecide} onChange={onChange} />
    </li>
  );
}

/** RS-02b / RS-02c: enter the missing score, or Absent (0 for the missing part), or Incomplete (I). */
function DecidePanel({ sheet, r, onClose, onDone }: { sheet: Sheet; r: SheetRow; onClose: () => void; onDone: (msg: string) => void }) {
  const act = useAction();
  const part: "ca" | "exam" = r.missing.includes("CA") ? "ca" : "exam";
  const canType = part === "ca" || r.examSource !== "EXAM";
  const [choice, setChoice] = useState<"SCORE" | "ABSENT" | "INCOMPLETE">(r.decision ?? (canType ? "SCORE" : "INCOMPLETE"));
  const [v, setV] = useState("");
  const max = part === "ca" ? sheet.weights.ca : sheet.weights.exam;
  const num = v.trim() === "" ? null : Number(v);
  const pv = choice === "SCORE" ? preview(part === "ca" ? num : r.ca ?? null, part === "exam" ? num : r.exam ?? null) : choice === "ABSENT" ? preview(part === "ca" ? 0 : r.ca ?? 0, part === "exam" ? 0 : r.exam ?? 0) : null;
  const first = r.fullName.split(" ")[0];
  return (
    <Panel
      open
      onClose={onClose}
      width="md"
      title={`${r.fullName} · ${r.flag ?? "missing"}`}
      description={`${r.matricNumber} · ${r.centre ?? ""} · CA ${sc(r.ca)} · exam ${sc(r.exam)}`}
      onSubmit={async () => {
        if (choice === "SCORE") {
          if (num == null || !half(v) || num > max) {
            act.setFields({ [part]: `${part === "ca" ? "Coursework" : "Exam"} is out of ${max}: enter 0 to ${max} (halves allowed).` });
            return;
          }
          const res = await act.run("d", "PUT", `/results/sheets/${sheet.id}/rows/${r.studentId}`, { [part]: num, decision: null });
          if (res.ok) onDone(`${first}'s ${part === "ca" ? "coursework" : "exam score"} saved: ${num}`);
        } else {
          const res = await act.run("d", "PUT", `/results/sheets/${sheet.id}/rows/${r.studentId}`, { decision: choice });
          if (res.ok) onDone(choice === "ABSENT" ? `${first} marked absent: 0 for the missing ${part === "ca" ? "coursework" : "exam"}` : `${first} marked Incomplete (I): not counted in GPA`);
        }
      }}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "d"}>
            Save
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="text-label text-ink">What to do</legend>
        {(
          [
            ...(canType ? [["SCORE", `Enter the ${part === "ca" ? "coursework" : "exam"} score`, part === "exam" ? "For a make-up or special sitting marked outside the exam marking." : "Typed here or uploaded with the coursework file."]] : []),
            ["INCOMPLETE", "Absent with an approved reason: Incomplete (I)", "Grade I, not counted in GPA. It becomes a grade later through the HOD's return or a change request."],
            ["ABSENT", `Absent without a reason: 0 for the ${part === "ca" ? "coursework" : "exam"}`, "The total is worked out with 0 for the missing part (usually F, a carry-over)."],
          ] as [string, string, string][]
        ).map(([k, l, h]) => (
          <label key={k} className="flex min-h-12 cursor-pointer items-start gap-3 py-2">
            <input type="radio" name="what" className="mt-1 size-5 accent-[var(--brand)]" checked={choice === k} onChange={() => setChoice(k as typeof choice)} />
            <span className="flex flex-col">
              <span className="text-body-lg text-ink">{l}</span>
              <span className="text-body-sm text-ink-2">{h}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {!canType ? <p className="text-body-sm text-ink-2">This exam score comes from the exam marking. If it is wrong, ask the exam officer to correct it there.</p> : null}
      {choice === "SCORE" ? (
        <TextField label={`${part === "ca" ? "Coursework" : "Exam"} score / ${max}`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value.replace(/[^0-9.]/g, ""))} error={act.fields[part]} hint={pv ? `Total ${pv.total} → grade ${pv.grade}` : undefined} autoFocus />
      ) : null}
      {choice === "ABSENT" && pv ? <p className="text-body text-ink">{`Total ${pv.total} → grade ${pv.grade}`}</p> : null}
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "That did not save. Try again."} /> : null}
    </Panel>
  );
}

/** RS-03 preview → RS-04 / RS-06c confirm. A resubmission carries her answer to the return. */
function SubmitPanel({ open, sheet, onClose, onDone }: { open: boolean; sheet: Sheet; onClose: () => void; onDone: (s: Sheet, msg: string) => void }) {
  const act = useAction();
  const [sure, setSure] = useState(false);
  const [answer, setAnswer] = useState("");
  // The confirm starts unticked each time the preview opens (after "Keep editing" too), like every other confirm.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSure(false);
      act.reset();
    }
  }
  const again = sheet.status === "RETURNED";
  const st = sheet.stats;
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="lg"
      title={again ? `Resubmit ${sheet.course.code}?` : `Submit ${sheet.course.code}?`}
      description={`${st.students} students · ${st.label}. Once submitted the sheet is locked; it goes to the HOD first.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep editing
          </Button>
          <Button
            leadingIcon="send"
            disabled={!sure}
            loading={act.busy === "s"}
            onClick={async () => {
              const r = await act.run<Sheet>("s", "POST", `/results/sheets/${sheet.id}/submit`, { confirm: true, answer: again ? answer.trim() || null : null });
              if (r.ok) onDone(r.data, again ? `Resubmitted · ${r.data.statusLabel.toLowerCase().replace("hod", "HOD")}` : `Submitted · ${r.data.statusLabel.toLowerCase().replace("hod", "HOD")}. The sheet is locked.`);
            }}
          >
            {again ? "Resubmit" : "Submit"}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Graded", String(st.complete)],
          ["Missing", String(st.missing)],
          ["Pass rate", st.passRate != null ? `${st.passRate}%` : "—"],
          ["Average", st.average != null ? String(st.average) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-col rounded-md bg-subtle p-3">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h3 text-ink">{v}</span>
          </div>
        ))}
      </div>
      <p className="text-body text-ink-2">{st.grades.map((g) => `${g.grade} ${g.count}`).join(" · ")}</p>
      {sheet.rows.some((r) => r.decision) ? (
        <ul className="flex flex-col gap-1 text-body text-ink">
          {sheet.rows
            .filter((r) => r.decision)
            .map((r) => (
              <li key={r.studentId}>{`${r.fullName}: ${r.decision === "ABSENT" ? "absent (0 for the missing part)" : "Incomplete (I)"}`}</li>
            ))}
        </ul>
      ) : null}
      {again ? (
        <TextArea label={`Your answer to ${sheet.returned?.by ?? "the HOD"}`} value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={1000} hint="Say what you fixed. It stays on the timeline." error={act.fields.answer} />
      ) : null}
      <Checkbox label="The scores are final. I understand the sheet locks when I submit." checked={sure} onChange={(e) => setSure(e.target.checked)} />
      {act.error && !act.fields.answer ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
    </Panel>
  );
}

/** RS-02 "Upload coursework": file → row report (ready / need fixing / not in the file) → confirm. Nothing changes until confirmed. */
function UploadPanel({ open, sheet, onClose, onDone }: { open: boolean; sheet: Sheet; onClose: () => void; onDone: (s: Sheet, msg: string) => void }) {
  const act = useAction();
  const file = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<CaCheck | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setReport(null);
    setMsg(null);
    onClose();
  };
  return (
    <Panel
      open={open}
      onClose={close}
      width="lg"
      title={`Upload coursework · ${sheet.course.code}`}
      description={`A CSV with the columns matric_number and ca (out of ${sheet.weights.ca}, halves allowed). Download the template: it lists every student on the sheet.`}
      footer={
        report ? (
          <>
            <Button variant="ghost" onClick={() => setReport(null)}>
              Choose another file
            </Button>
            <Button
              disabled={!report.ready}
              loading={act.busy === "c"}
              onClick={async () => {
                const r = await act.run<Sheet>("c", "POST", `/results/sheets/${sheet.id}/ca/uploads/${report.id}/confirm`);
                if (r.ok) {
                  setReport(null);
                  onDone(r.data, `Coursework added for ${report.ready} student${report.ready === 1 ? "" : "s"}${report.needFixing ? `; ${report.needFixing} row${report.needFixing === 1 ? "" : "s"} left out` : ""}`);
                }
              }}
            >
              {`Add ${report.ready} score${report.ready === 1 ? "" : "s"}`}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              leadingIcon="upload_file"
              loading={busy}
              onClick={async () => {
                const f = file.current?.files?.[0];
                if (!f) {
                  setMsg("Choose the CSV file first.");
                  return;
                }
                setBusy(true);
                setMsg(null);
                const up = await putFile(`/results/sheets/${sheet.id}/ca/upload-link`, f);
                if (!up.ok) {
                  setBusy(false);
                  setMsg(up.message);
                  return;
                }
                const r = await act.run<CaCheck>("k", "POST", `/results/sheets/${sheet.id}/ca/check`, { key: up.key, fileName: f.name });
                setBusy(false);
                if (r.ok) setReport(r.data);
              }}
            >
              Check the file
            </Button>
          </>
        )
      }
    >
      {report ? (
        <>
          <Banner tone={report.needFixing ? "warning" : "success"} title={report.message}>
            {report.needFixing ? "Rows that need fixing are left out. Fix them in the file and upload again, or type those scores on the sheet." : "Nothing changes until you add the scores."}
          </Banner>
          {report.needFixing ? (
            <section aria-labelledby="fix-h" className="flex flex-col gap-2">
              <h3 id="fix-h" className="text-label-lg text-ink">{`Rows to fix (${report.needFixing})`}</h3>
              <ul className="flex flex-col divide-y divide-line rounded-md border border-line">
                {report.rows
                  .filter((x) => x.status === "NEEDS_FIXING")
                  .map((x) => (
                    <li key={x.row} className="flex flex-wrap gap-2 px-3 py-2 text-body">
                      <span className="font-mono text-ink-2">{`Row ${x.row}`}</span>
                      <span className="font-mono text-ink">{x.matricNumber || "(no matric)"}</span>
                      <span className="text-danger">{x.problem}</span>
                    </li>
                  ))}
              </ul>
            </section>
          ) : null}
          {report.missingStudents.length ? (
            <p className="text-body text-ink-2">{`Not in the file (their coursework stays as it is): ${report.missingStudents.slice(0, 6).map((x) => x.fullName).join(", ")}${report.missingStudents.length > 6 ? ` and ${report.missingStudents.length - 6} more` : ""}.`}</p>
          ) : null}
        </>
      ) : (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-label text-ink">Coursework file (CSV, up to 2 MB)</span>
            <input ref={file} type="file" accept=".csv,text/csv" className="text-body file:mr-3 file:h-10 file:rounded-md file:border-0 file:bg-brand-subtle file:px-3 file:text-label file:text-brand" />
          </label>
          <a href={`/api/v1/results/sheets/${sheet.id}/ca/template.csv`} className="inline-flex min-h-12 w-fit items-center gap-1 text-label text-brand hover:underline md:min-h-0">
            <Icon name="download" size={20} /> Download the template
          </a>
        </>
      )}
      {msg ? <Banner tone="danger" title={msg} /> : null}
      {act.error ? <Banner tone="danger" title={act.error.message ?? "We could not read the file. Try again."} /> : null}
    </Panel>
  );
}

/** RS-07 request a change after submitting: coursework or exam, new score, reason, evidence and an optional file. */
function ChangePanel({ sheet, r, onClose, onDone }: { sheet: Sheet; r: SheetRow; onClose: () => void; onDone: (msg: string) => void }) {
  const act = useAction();
  const [part, setPart] = useState<"CA" | "EXAM">("EXAM");
  const [v, setV] = useState("");
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const [fileMsg, setFileMsg] = useState<string | null>(null);
  const num = v.trim() === "" ? null : Number(v);
  const pv = num == null ? null : preview(part === "CA" ? num : r.ca ?? 0, part === "EXAM" ? num : r.exam ?? 0);
  return (
    <Panel
      open
      onClose={onClose}
      variant="sheet"
      title={`Request a change · ${r.fullName}`}
      description={`${sheet.course.code} · ${r.matricNumber} · now CA ${sc(r.ca)} + exam ${sc(r.exam)} = ${sc(r.total)} ${r.grade ?? ""}. The HOD approves, then the ODeL director signs off; it applies at once and waits for Senate to note it.`}
      onSubmit={async () => {
        let evidenceKey: string | null = null;
        const f = file.current?.files?.[0];
        if (f) {
          const up = await putFile("/results/changes/evidence-link", f);
          if (!up.ok) {
            setFileMsg(up.message);
            return;
          }
          evidenceKey = up.key;
        }
        const res = await act.run<Change>("c", "POST", `/results/sheets/${sheet.id}/changes`, { studentId: r.studentId, part, newScore: num, reason: reason.trim(), evidence: evidence.trim(), evidenceKey });
        if (res.ok) {
          // An Incomplete has no total: "I → 70 A", not "undefined I → 70 A".
          onDone(`Sent to the HOD · ${r.fullName} ${sheet.course.code} ${totalGrade(res.data.old)} → ${totalGrade(res.data.new)}. Follow it under Change requests.`);
        }
      }}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" leadingIcon="send" loading={act.busy === "c"}>
            Send to the HOD
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="text-label text-ink">What to change</legend>
        {(
          [
            ["CA", `Coursework (now ${sc(r.ca)} / ${sheet.weights.ca})`],
            ["EXAM", `Exam (now ${sc(r.exam)} / ${sheet.weights.exam})`],
          ] as const
        ).map(([k, l]) => (
          <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3 md:min-h-9">
            <input type="radio" name="part" className="size-5 accent-[var(--brand)]" checked={part === k} onChange={() => setPart(k)} />
            <span className="text-body-lg text-ink">{l}</span>
          </label>
        ))}
      </fieldset>
      <TextField label={`New ${part === "CA" ? "coursework" : "exam"} score / ${part === "CA" ? sheet.weights.ca : sheet.weights.exam}`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value.replace(/[^0-9.]/g, ""))} error={act.fields.newScore} hint={pv ? `Total ${sc(r.total)} ${r.grade ?? ""} → ${pv.total} ${pv.grade}` : undefined} />
      <TextArea label="Why it changes" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} error={act.fields.reason} placeholder="e.g. Question 3 was re-marked: 8 marks were not added." />
      <TextField label="Evidence" value={evidence} onChange={(e) => setEvidence(e.target.value)} error={act.fields.evidence} placeholder="e.g. Script page 4 re-marked" />
      <label className="flex flex-col gap-1">
        <span className="text-label text-ink">Attach a file (optional: PDF or photo, up to 5 MB)</span>
        <input ref={file} type="file" accept=".pdf,image/png,image/jpeg" className="text-body file:mr-3 file:h-10 file:rounded-md file:border-0 file:bg-brand-subtle file:px-3 file:text-label file:text-brand" />
      </label>
      {fileMsg ? <Banner tone="danger" title={fileMsg} /> : null}
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "That did not send. Try again."} /> : null}
    </Panel>
  );
}

/**
 * B8: coursework sent from the gradebook shows "From assessments" and cannot be typed over (`409 ca_from_assessments`). The
 * lecturer can change the source to Typed to type or upload it here instead; sending from the gradebook again sets it back.
 */
function CourseworkSource({ sheet, editable, onChanged }: { sheet: Sheet; editable: boolean; onChanged: (s: Sheet) => void }) {
  const act = useAction();
  const [confirm, setConfirm] = useState(false);
  async function change() {
    const r = await act.run<Sheet>("src", "PUT", `/results/sheets/${sheet.id}/ca-source`, { source: "TYPED" });
    if (r.ok) {
      setConfirm(false);
      onChanged(r.data);
    }
  }
  return (
    <Banner
      tone="info"
      icon="calculate"
      title="Coursework from assessments"
      action={
        editable ? (
          confirm ? (
            <span className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" loading={act.busy === "src"} onClick={change}>
                Yes, type it here instead
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
                Keep from assessments
              </Button>
            </span>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>
              Type or upload coursework here instead
            </Button>
          )
        ) : undefined
      }
    >
      {`The CA column comes from the ${sheet.course.code} gradebook (quizzes and assignments), so nobody retypes it. To correct one, change the mark in Assessments and send the gradebook again.`}
      {confirm ? " Typing here stops the gradebook from filling this column until you send it again." : ""}
      {act.error ? <span className="block text-danger">{act.error.message}</span> : null}
    </Banner>
  );
}
