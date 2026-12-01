"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { fromLocalInput, marks, toLocalInput } from "@/lib/b8";
import { startUpload } from "@/lib/media-upload";
import { api, messageOf } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import type { Assessment, AssessmentIn, UploadLink } from "@/lib/types-b8";
import { Toast } from "@/components/b7/client-bits";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { TextField } from "@/components/ui/text-field";

const TYPES = ["pdf", "docx", "txt", "jpg", "png"];

interface RubricLine {
  title: string;
  levels: { label: string; marks: string }[];
}

/**
 * AB-02 quiz settings / AB-05 assignment builder: title, instructions, dates, limits (quiz) or the late rule, file rules,
 * marking due and the rubric (assignment). A draft changes freely; once published only the title, instructions, the
 * closing or due time, the late rule and marking due change (AB-02b), and a started quiz keeps its limits.
 */
export function SettingsForm({ a }: { a: Assessment }) {
  const router = useRouter();
  const act = useAction();
  const draft = a.status === "DRAFT";
  const canEdit = a.can.edit;
  const [toast, setToast] = useState<string | null>(null);
  const [title, setTitle] = useState(a.title);
  const [instructions, setInstructions] = useState(a.instructions ?? "");
  const [opensAt, setOpensAt] = useState(toLocalInput(a.opensAt));
  const [closesAt, setClosesAt] = useState(toLocalInput(a.closesAt));
  // quiz
  const [timeLimit, setTimeLimit] = useState(a.quiz?.timeLimitMinutes ? String(a.quiz.timeLimitMinutes) : "");
  const [attemptLimit, setAttemptLimit] = useState(String(a.quiz?.attemptLimit ?? 1));
  const [showResults, setShowResults] = useState<string>(a.quiz?.showResults ?? "AFTER_SUBMIT");
  // assignment
  const as = a.assignment;
  const [lateRule, setLateRule] = useState<string>(as?.lateRule ?? "ACCEPT");
  const [penalty, setPenalty] = useState(String(as?.latePenaltyPercent ?? 10));
  const [lateClosesAt, setLateClosesAt] = useState(toLocalInput(as?.lateClosesAt));
  const [maxFileMb, setMaxFileMb] = useState(String(as?.maxFileMb ?? 10));
  const [types, setTypes] = useState<string[]>(as?.allowedTypes ?? ["pdf", "docx", "txt"]);
  const [markingDueOn, setMarkingDueOn] = useState(as?.markingDueOn ?? "");
  const [rubric, setRubric] = useState<RubricLine[]>(() => (as?.rubric ?? []).map((c) => ({ title: c.title, levels: c.levels.map((l) => ({ label: l.label, marks: String(l.marks) })) })));

  const rubricTotal = rubric.reduce((sum, c) => sum + Math.max(0, ...c.levels.map((l) => Number(l.marks) || 0)), 0);

  async function save() {
    const body: AssessmentIn = { title, instructions, opensAt: fromLocalInput(opensAt), closesAt: fromLocalInput(closesAt) };
    if (a.kind === "QUIZ") {
      body.timeLimitMinutes = timeLimit ? Number(timeLimit) : null;
      body.attemptLimit = Number(attemptLimit);
      body.showResults = showResults;
    } else {
      body.lateRule = lateRule;
      body.latePenaltyPercent = Number(penalty) || 0;
      body.lateClosesAt = lateRule === "ACCEPT" ? fromLocalInput(lateClosesAt) : undefined;
      body.maxFileMb = Number(maxFileMb);
      body.allowedTypes = types;
      body.markingDueOn = markingDueOn || undefined;
      if (draft) body.rubric = rubric.map((c) => ({ title: c.title, levels: c.levels.map((l) => ({ label: l.label, marks: Number(l.marks) || 0 })) }));
    }
    const r = await act.run<Assessment>("save", "PUT", `/assessments/${a.id}`, body);
    if (r.ok) {
      setToast(draft ? "Draft saved" : "Settings saved · students see the new times");
      router.refresh();
    }
  }

  const lockedAfterPublish = !draft;
  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Toast text={toast} onClose={() => setToast(null)} />
      <h2 className="text-h4 text-ink">{a.kind === "QUIZ" ? "Quiz settings" : "Assignment settings"}</h2>
      {!draft && canEdit ? <p className="text-body-sm text-ink-2">It is published: you can change the title, instructions, the closing or due time{a.kind === "ASSIGNMENT" ? ", the late rule and when marking is due" : ""}. Students are told of a new time.</p> : null}
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message} /> : null}
      <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} error={act.fields.title} disabled={!canEdit} />
      <TextArea label={a.kind === "QUIZ" ? "Instructions" : "Brief"} value={instructions} onChange={(e) => setInstructions(e.target.value)} disabled={!canEdit} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Opens" type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} error={act.fields.opensAt} disabled={!canEdit || lockedAfterPublish} hint="Lagos time" />
        <TextField label={a.kind === "QUIZ" ? "Closes" : "Due"} type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} error={act.fields.closesAt} disabled={!canEdit} hint="Lagos time" />
      </div>
      {a.kind === "QUIZ" ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Time limit (minutes)" inputMode="numeric" value={timeLimit} onChange={(e) => setTimeLimit(e.target.value.replace(/\D/g, ""))} error={act.fields.timeLimitMinutes} disabled={!canEdit || lockedAfterPublish} hint="Empty for no limit" />
          <TextField label="Attempts allowed" inputMode="numeric" value={attemptLimit} onChange={(e) => setAttemptLimit(e.target.value.replace(/\D/g, ""))} error={act.fields.attemptLimit} disabled={!canEdit || lockedAfterPublish} hint="The best attempt counts" />
          <SelectField label="Results show" value={showResults} onChange={(e) => setShowResults(e.target.value)} disabled={!canEdit || lockedAfterPublish}>
            <option value="AFTER_SUBMIT">As soon as she submits</option>
            <option value="AFTER_CLOSE">After the quiz closes</option>
          </SelectField>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField label="After the due time" value={lateRule} onChange={(e) => setLateRule(e.target.value)} disabled={!canEdit}>
              <option value="ACCEPT">Accept late work, marked late</option>
              <option value="CLOSED">Take nothing after the due time</option>
            </SelectField>
            {lateRule === "ACCEPT" ? (
              <>
                <TextField label="Late penalty (% of the total)" inputMode="numeric" value={penalty} onChange={(e) => setPenalty(e.target.value.replace(/\D/g, ""))} error={act.fields.latePenaltyPercent} disabled={!canEdit} />
                <TextField label="Late work accepted until" type="datetime-local" value={lateClosesAt} onChange={(e) => setLateClosesAt(e.target.value)} disabled={!canEdit} hint="Empty: 7 days after the due time" />
              </>
            ) : null}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Largest file (MB)" inputMode="numeric" value={maxFileMb} onChange={(e) => setMaxFileMb(e.target.value.replace(/\D/g, ""))} error={act.fields.maxFileMb} disabled={!canEdit || lockedAfterPublish} hint="1 to 50 MB" />
            <TextField label="Marking due" type="date" value={markingDueOn} onChange={(e) => setMarkingDueOn(e.target.value)} disabled={!canEdit} hint="Empty: 7 days after the due date" />
          </div>
          <fieldset className="flex flex-col gap-1">
            <legend className="text-label text-ink">File types students may upload</legend>
            <div className="flex flex-wrap gap-x-5">
              {TYPES.map((t) => (
                <Checkbox key={t} label={t.toUpperCase()} checked={types.includes(t)} disabled={!canEdit || lockedAfterPublish} onChange={() => setTypes(types.includes(t) ? types.filter((x) => x !== t) : [...types, t])} />
              ))}
            </div>
            {act.fields.allowedTypes ? <p className="text-body-sm text-danger">{act.fields.allowedTypes}</p> : null}
          </fieldset>
          <RubricEditor rubric={rubric} onChange={setRubric} disabled={!canEdit || lockedAfterPublish} total={rubricTotal} fields={act.fields} />
        </>
      )}
      {canEdit ? (
        <div className="flex justify-end">
          <Button type="submit" loading={act.busy === "save"}>
            {draft ? "Save draft" : "Save changes"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

/** AB-05 rubric: lines (criteria) with their levels and marks; "Rubric adds up to 10". */
function RubricEditor({ rubric, onChange, disabled, total, fields }: { rubric: RubricLine[]; onChange: (r: RubricLine[]) => void; disabled: boolean; total: number; fields: Record<string, string> }) {
  const setLine = (i: number, line: RubricLine) => onChange(rubric.map((x, k) => (k === i ? line : x)));
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-label text-ink">Rubric</legend>
      {rubric.map((c, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-md border border-line p-3">
          <div className="flex items-end gap-2">
            <TextField label={`Line ${i + 1}`} value={c.title} onChange={(e) => setLine(i, { ...c, title: e.target.value })} disabled={disabled} error={fields[`rubric[${i}].title`]} placeholder="Correct insertion" />
            {!disabled ? (
              <Button variant="ghost" size="sm" type="button" leadingIcon="delete" onClick={() => onChange(rubric.filter((_, k) => k !== i))}>
                Remove line
              </Button>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            {c.levels.map((l, j) => (
              <div key={j} className="grid grid-cols-[1fr_96px_auto] items-end gap-2">
                <TextField label={`Level ${j + 1}`} value={l.label} onChange={(e) => setLine(i, { ...c, levels: c.levels.map((x, k) => (k === j ? { ...x, label: e.target.value } : x)) })} disabled={disabled} />
                <TextField label="Marks" inputMode="decimal" value={l.marks} onChange={(e) => setLine(i, { ...c, levels: c.levels.map((x, k) => (k === j ? { ...x, marks: e.target.value.replace(/[^0-9.]/g, "") } : x)) })} disabled={disabled} />
                {!disabled && c.levels.length > 1 ? (
                  <button type="button" aria-label={`Remove level ${j + 1} of line ${i + 1}`} className="flex size-12 items-center justify-center rounded-md text-icon hover:bg-subtle" onClick={() => setLine(i, { ...c, levels: c.levels.filter((_, k) => k !== j) })}>
                    <Icon name="delete" />
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
            {!disabled ? (
              <Button variant="ghost" size="sm" type="button" leadingIcon="add" className="w-fit" onClick={() => setLine(i, { ...c, levels: [...c.levels, { label: "", marks: "0" }] })}>
                Add a level
              </Button>
            ) : null}
            {fields[`rubric[${i}].levels`] ? <p className="text-body-sm text-danger">{fields[`rubric[${i}].levels`]}</p> : null}
          </div>
        </div>
      ))}
      {!disabled ? (
        <Button variant="secondary" size="sm" type="button" leadingIcon="add" className="w-fit" onClick={() => onChange([...rubric, { title: "", levels: [{ label: "Full", marks: "2" }, { label: "Partly", marks: "1" }, { label: "Missing", marks: "0" }] }])}>
          Add criterion
        </Button>
      ) : null}
      <p className={`flex items-center gap-1 text-label ${total > 0 ? "text-success-ink" : "text-warning-ink"}`}>
        <Icon name={total > 0 ? "check_circle" : "warning"} size={20} />
        {total > 0 ? `Rubric adds up to ${marks(total)}` : "Add at least one line whose top level gives marks"}
      </p>
    </fieldset>
  );
}

/** "Attach brief or marking guide (PDF)": straight to storage through the upload link, then recorded on the assignment. */
export function BriefUpload({ a }: { a: Assessment }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const brief = a.assignment?.brief;

  async function upload(file: File) {
    setBusy(true);
    setMessage(null);
    const link = await api<UploadLink>("POST", `/assessments/${a.id}/brief/upload-link`, { fileName: file.name, size: file.size });
    if (!link.ok) {
      setBusy(false);
      setMessage({ ok: false, text: messageOf(link.error) });
      return;
    }
    try {
      await startUpload({ protocol: "PUT", url: link.data.url, headers: link.data.headers }, file, (sent, total) => setProgress(Math.round((sent / total) * 100))).done;
    } catch {
      setBusy(false);
      setProgress(null);
      setMessage({ ok: false, text: "The upload did not finish. Check your connection and try again." });
      return;
    }
    const saved = await api<Assessment>("PUT", `/assessments/${a.id}/brief`, { key: link.data.key, fileName: file.name });
    setBusy(false);
    setProgress(null);
    if (saved.ok) {
      setMessage({ ok: true, text: `Brief attached · ${file.name}` });
      router.refresh();
    } else setMessage({ ok: false, text: messageOf(saved.error) });
  }

  return (
    <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <h2 className="text-h4 text-ink">Brief or marking guide</h2>
      {brief ? (
        <p className="flex items-center gap-2 text-body text-ink">
          <Icon name="picture_as_pdf" className="text-danger" />
          {brief.url ? (
            <a href={brief.url} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">
              {brief.fileName}
            </a>
          ) : (
            brief.fileName
          )}
        </p>
      ) : (
        <p className="text-body text-ink-2">No file attached. Students see the brief text above and the rubric.</p>
      )}
      {a.can.edit ? (
        <label className="inline-flex min-h-12 w-fit cursor-pointer items-center gap-2 rounded-md border-[1.5px] border-brand px-4 text-label text-brand hover:bg-brand-subtle md:min-h-10">
          <Icon name="upload_file" />
          {busy ? (progress != null ? `Uploading ${progress}%` : "Starting…") : brief ? "Replace the PDF" : "Attach a PDF"}
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) upload(f);
            }}
          />
        </label>
      ) : null}
      {message ? <p role="status" className={`text-body-sm ${message.ok ? "text-success-ink" : "text-danger"}`}>{message.text}</p> : null}
    </section>
  );
}
