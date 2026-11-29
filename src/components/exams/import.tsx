"use client";

// XO-04 import questions from a file with a row-by-row report; XO-04c fix a row in place; skip; add the ready rows.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { Bank, ImportRow, QImport } from "@/lib/types-b5";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { putFile } from "./upload";

export function ImportQuestions({ bank }: { bank: Bank }) {
  const router = useRouter();
  const act = useAction();
  const [imp, setImp] = useState<QImport | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fix, setFix] = useState<ImportRow | null>(null);
  const [showAll, setShowAll] = useState(false);
  async function check() {
    if (!file) return setError("Choose the filled template first (CSV or Excel .xlsx).");
    setBusy(true);
    setError(null);
    const up = await putFile(`/exam/banks/${bank.id}/imports/upload-link`, file);
    if (!up.ok) {
      setBusy(false);
      return setError(up.message);
    }
    const r = await act.run<QImport>("check", "POST", `/exam/banks/${bank.id}/imports`, { key: up.key, fileName: file.name });
    setBusy(false);
    if (r.ok) setImp(r.data);
    else setError(r.error.fields?.file ?? r.error.message ?? "We could not check the file.");
  }
  async function rowCall(row: number, skip: boolean, body?: unknown) {
    if (!imp) return;
    const r = await act.run<QImport>(`row-${row}`, skip ? "POST" : "PUT", `/exam/banks/${bank.id}/imports/${imp.id}/rows/${row}${skip ? "/skip" : ""}`, body);
    if (r.ok) {
      setImp(r.data);
      setFix(null);
    }
  }
  if (bank.status === "LOCKED") return <Banner tone="info" icon="lock" title="This bank is locked for the exam">Ask the exam officer to unlock it before importing questions.</Banner>;
  if (!imp)
    return (
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5">
          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line-strong p-6 text-center hover:bg-subtle">
            <Icon name="upload_file" size={32} className="text-icon-2" />
            <span className="text-label-lg text-ink">{file ? file.name : "Choose the filled template"}</span>
            <span className="text-body-sm text-ink-2">CSV (UTF-8) or Excel .xlsx (first sheet), up to 5 MB and 2,000 rows</span>
            <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          {error ? <Banner tone="danger" title={error} /> : null}
          <div className="flex flex-wrap gap-3">
            <Button onClick={check} loading={busy} leadingIcon="fact_check">
              Check the file
            </Button>
            <a href="/api/v1/exam/banks/template.csv" className="inline-flex h-12 items-center gap-2 rounded-md px-4 text-label text-brand hover:bg-brand-subtle md:h-10">
              <Icon name="download" /> Download the template
            </a>
          </div>
          <p className="text-body-sm text-ink-2">Nothing is added until you confirm the report. New questions wait for review{bank.reviewRequired ? "" : " (this bank approves them as they are added)"}.</p>
        </div>
        <aside className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-5 text-body text-ink-2">
          <h2 className="text-h4 text-ink">The template&apos;s columns</h2>
          <p>
            <span className="font-mono text-body-sm">type</span>: single, multiple, true/false or theory
          </p>
          <p>
            <span className="font-mono text-body-sm">topic</span>: one of {bank.topics.map((t) => t.name).join(", ")}
          </p>
          <p>
            <span className="font-mono text-body-sm">difficulty</span>: easy, medium or hard · <span className="font-mono text-body-sm">marks</span>: empty = 1; theory needs marks
          </p>
          <p>
            <span className="font-mono text-body-sm">answer</span>: the letter(s) (B, or A;C), True/False, empty for theory
          </p>
          <p>
            <span className="font-mono text-body-sm">marking_guide</span>: theory only, like “Push opening brackets (3); Check the top matches (4)”
          </p>
        </aside>
      </section>
    );
  const bad = imp.rows.filter((r) => r.status === "NEEDS_FIXING");
  const shown = showAll ? bad : bad.slice(0, 8);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Rows in file", imp.rowsInFile, ""],
          ["Ready to add", imp.status === "ADDED" ? imp.added : imp.ready, "text-success-ink"],
          ["Need fixing", imp.needFixing, imp.needFixing ? "text-danger" : ""],
          ["Skipped", imp.skipped, ""],
        ].map(([k, v, tone]) => (
          <div key={k as string} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className={`text-h2 ${tone || "text-ink"}`}>{Number(v).toLocaleString("en-NG")}</span>
          </div>
        ))}
      </div>
      {imp.status === "ADDED" ? (
        <Banner tone="success" title={imp.message} action={<Link href={`/staff/question-banks/${bank.id}?status=AWAITING_REVIEW`}>Open the questions awaiting review</Link>} />
      ) : (
        <>
          <p className="text-body text-ink-2">
            {imp.fileName} · checked by {imp.checkedBy}. Fix a row and it moves to ready; skip it and it is left out. Rows still needing fixing are skipped when you add.
          </p>
          {bad.length ? (
            <section className="flex flex-col rounded-lg border border-line bg-surface">
              <h2 className="border-b border-line px-4 py-3 text-h4 text-ink">Rows to fix ({bad.length})</h2>
              <ul>
                {shown.map((r) => (
                  <li key={r.row} className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-0 md:flex-row md:items-center">
                    <span className="w-16 font-mono text-label text-ink-2">Row {r.row}</span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-body text-ink">{r.text || "(no question)"}</span>
                      <span className="text-body-sm text-danger">{r.problems.join(" · ")}</span>
                    </span>
                    <span className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setFix(r)}>{`Fix row ${r.row}`}</Button>
                      <Button size="sm" variant="ghost" loading={act.busy === `row-${r.row}`} onClick={() => rowCall(r.row, true)}>
                        Skip
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
              {bad.length > shown.length ? (
                <button type="button" onClick={() => setShowAll(true)} className="cursor-pointer px-4 py-3 text-left text-label text-brand hover:underline">
                  {`+ ${bad.length - shown.length} more rows to fix · show all`}
                </button>
              ) : null}
            </section>
          ) : (
            <Banner tone="success" title="Every row is ready" />
          )}
          {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
          <div className="flex flex-wrap gap-3">
            <Button
              loading={act.busy === "confirm"}
              disabled={!imp.ready}
              onClick={async () => {
                const r = await act.run<QImport>("confirm", "POST", `/exam/banks/${bank.id}/imports/${imp.id}/confirm`);
                if (r.ok) {
                  setImp(r.data);
                  router.refresh();
                }
              }}
            >
              {`Add ${imp.ready} question${imp.ready === 1 ? "" : "s"}`}
            </Button>
            <Button variant="ghost" onClick={() => setImp(null)}>
              Check another file
            </Button>
          </div>
        </>
      )}
      {fix ? <FixRow row={fix} bank={bank} busy={act.busy === `row-${fix.row}`} errors={act.fields} onClose={() => setFix(null)} onSave={(b) => rowCall(fix.row, false, b)} /> : null}
      {imp.rows.some((r) => r.status === "READY") && imp.status !== "ADDED" ? (
        <details className="rounded-lg border border-line bg-surface p-4">
          <summary className="cursor-pointer text-label text-ink">Rows ready to add ({imp.ready})</summary>
          <ul className="mt-2 flex flex-col gap-1 text-body text-ink-2">
            {imp.rows
              .filter((r) => r.status === "READY")
              .slice(0, 50)
              .map((r) => (
                <li key={r.row} className="flex gap-2">
                  <span className="font-mono">{r.row}</span>
                  <Badge tone="success">Ready</Badge>
                  <span className="truncate">{r.text}</span>
                </li>
              ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

function FixRow({ row, bank, busy, errors, onClose, onSave }: { row: ImportRow; bank: Bank; busy: boolean; errors: Record<string, string>; onClose: () => void; onSave: (b: unknown) => void }) {
  const [v, setV] = useState({ type: (row.type ?? "single").toLowerCase(), topic: row.topic ?? "", difficulty: (row.difficulty ?? "easy").toLowerCase(), marks: row.marks == null ? "" : String(row.marks), text: row.text ?? "", options: [...row.options, "", "", "", "", "", ""].slice(0, 6), answer: row.answer ?? "", markingGuide: row.markingGuide ?? "" });
  const topicKnown = bank.topics.some((t) => t.name.toLowerCase() === v.topic.toLowerCase());
  return (
    <Panel
      open
      variant="sheet"
      onClose={onClose}
      title={`Fix row ${row.row}`}
      description={row.problems.join(" · ")}
      onSubmit={() => onSave({ ...v, marks: v.marks === "" ? null : Number(v.marks), options: v.options.filter((o) => o.trim()), markingGuide: v.markingGuide || null })}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Check the row again
          </Button>
        </>
      }
    >
      <SelectField label="Type" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>
        <option value="single">Single answer</option>
        <option value="multiple">Several answers</option>
        <option value="true/false">True or false</option>
        <option value="theory">Theory</option>
      </SelectField>
      <TextArea label="Question" value={v.text} onChange={(e) => setV({ ...v, text: e.target.value })} error={errors.text} />
      <SelectField label="Topic" value={topicKnown ? bank.topics.find((t) => t.name.toLowerCase() === v.topic.toLowerCase())!.name : ""} onChange={(e) => setV({ ...v, topic: e.target.value })} hint={!topicKnown && v.topic ? `The file says “${v.topic}”.` : undefined}>
        <option value="">Choose a topic</option>
        {bank.topics.map((t) => (
          <option key={t.id} value={t.name}>
            {t.name}
          </option>
        ))}
      </SelectField>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Difficulty" value={v.difficulty} onChange={(e) => setV({ ...v, difficulty: e.target.value })}>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </SelectField>
        <TextField label="Marks" inputMode="numeric" value={v.marks} onChange={(e) => setV({ ...v, marks: e.target.value.replace(/[^0-9]/g, "") })} />
      </div>
      {v.type === "single" || v.type === "multiple" ? (
        <div className="flex flex-col gap-2">
          {v.options.map((o, i) => (
            <TextField key={i} label={`Option ${"ABCDEF"[i]}`} value={o} onChange={(e) => setV({ ...v, options: v.options.map((x, j) => (j === i ? e.target.value : x)) })} />
          ))}
        </div>
      ) : null}
      {v.type !== "theory" ? <TextField label="Answer" value={v.answer} onChange={(e) => setV({ ...v, answer: e.target.value })} hint={v.type === "true/false" ? "True or False" : "The letter(s): B, or A;C"} /> : <TextArea label="Marking guide" value={v.markingGuide} onChange={(e) => setV({ ...v, markingGuide: e.target.value })} hint="Push opening brackets (3); Check the top matches (4)" />}
    </Panel>
  );
}
