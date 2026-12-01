"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import { timeLabel } from "@/lib/b10";
import type { OnlineRules, SittingDetail } from "@/lib/types-b10";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { Toast } from "@/components/b7/client-bits";

/** ISO instant → "2027-04-13T13:00" in Lagos time (UTC+1) for a datetime-local box, and back. */
const toLocal = (iso: string | null | undefined) => (iso ? new Date(Date.parse(iso) + 3600_000).toISOString().slice(0, 16) : "");
const fromLocal = (v: string) => (v ? new Date(Date.parse(`${v}:00+01:00`)).toISOString() : null);

/** PR-03 online exam rules (the exam officer and the ODeL admin change them; everyone else reads). */
export function RulesForm({ rules }: { rules: OnlineRules }) {
  const router = useRouter();
  const act = useAction();
  const [toast, setToast] = useState<string | null>(null);
  const [f, setF] = useState({
    online: rules.online,
    opensAt: toLocal(rules.opensAt),
    closesAt: toLocal(rules.closesAt),
    interval: String(rules.snapshotIntervalSeconds),
    gap: String(rules.snapshotGapMinutes),
    maxKb: String(rules.snapshotMaxKb),
    warnings: String(rules.maxWarnings),
    tabs: String(rules.allowedTabSwitches),
    keep: String(rules.keepSnapshotsDays),
  });
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  const ro = !rules.canEdit;
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await act.run<OnlineRules>("save", "PUT", `/exam/exams/${rules.examId}/online-rules`, {
          online: f.online,
          opensAt: fromLocal(f.opensAt),
          closesAt: fromLocal(f.closesAt),
          snapshotIntervalSeconds: Number(f.interval),
          snapshotGapMinutes: Number(f.gap),
          snapshotMaxKb: Number(f.maxKb),
          maxWarnings: Number(f.warnings),
          allowedTabSwitches: Number(f.tabs),
          keepSnapshotsDays: Number(f.keep),
        });
        if (r.ok) {
          setToast(r.data.message ?? "Online exam rules saved");
          router.refresh();
        }
      }}
    >
      <Toast text={toast} onClose={() => setToast(null)} />
      {ro ? (
        <Banner tone="info" title={rules.sittingsStarted ? "Students have started this exam online. Its rules cannot change now." : "You can read these rules. The exam officer of the course (or the ODeL admin) changes them."} />
      ) : null}
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
      <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
        <h2 className="text-h4 text-ink">Who sits it and when</h2>
        <Checkbox label="Students sit this exam online from home, with the camera on (proctored)" checked={f.online} disabled={ro} onChange={(e) => set("online", e.target.checked)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Window opens (Lagos time)" type="datetime-local" value={f.opensAt} disabled={ro} onChange={(e) => set("opensAt", e.target.value)} error={act.fields.opensAt} />
          <TextField label="Window closes (Lagos time)" type="datetime-local" value={f.closesAt} disabled={ro} onChange={(e) => set("closesAt", e.target.value)} error={act.fields.closesAt} hint={`The exam lasts ${rules.durationMinutes === 60 ? "1 hour" : `${rules.durationMinutes} minutes`}; a late start ends at the close.`} />
        </div>
      </section>
      <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
        <h2 className="text-h4 text-ink">Camera and warnings</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <TextField label="A photo every (seconds)" type="number" inputMode="numeric" value={f.interval} disabled={ro} onChange={(e) => set("interval", e.target.value)} error={act.fields.snapshotIntervalSeconds} hint="10 to 300" />
          <TextField label="Flag when no photo for (minutes)" type="number" inputMode="numeric" value={f.gap} disabled={ro} onChange={(e) => set("gap", e.target.value)} error={act.fields.snapshotGapMinutes} hint="1 to 30, longer than the photo interval" />
          <TextField label="Largest photo (KB)" type="number" inputMode="numeric" value={f.maxKb} disabled={ro} onChange={(e) => set("maxKb", e.target.value)} error={act.fields.snapshotMaxKb} hint="50 to 1,000" />
          <TextField label="Warnings before it is submitted for review" type="number" inputMode="numeric" value={f.warnings} disabled={ro} onChange={(e) => set("warnings", e.target.value)} error={act.fields.maxWarnings} hint="1 to 10" />
          <TextField label="Tab switches allowed before a flag" type="number" inputMode="numeric" value={f.tabs} disabled={ro} onChange={(e) => set("tabs", e.target.value)} error={act.fields.allowedTabSwitches} hint="0 to 20" />
          <TextField label="Delete photos after (days)" type="number" inputMode="numeric" value={f.keep} disabled={ro} onChange={(e) => set("keep", e.target.value)} error={act.fields.keepSnapshotsDays} hint="7 to 365" />
        </div>
        <p className="text-body-sm text-ink-2">Flags are worked out when a student submits: no photo for too long, too many tab switches, another device, or submitted after the last warning. There is no face matching.</p>
      </section>
      {!ro ? (
        <div>
          <Button type="submit" loading={act.busy === "save"}>
            Save rules
          </Button>
        </div>
      ) : null}
    </form>
  );
}

/** PR-02b clear or refer a flagged sitting with a note; PR-04b record the misconduct panel's outcome. */
export function DecideSitting({ d, kind }: { d: SittingDetail; kind: "decision" | "outcome" }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(kind === "decision" ? "CLEARED" : "CLEARED");
  const [note, setNote] = useState("");
  const options =
    kind === "decision"
      ? [
          ["CLEARED", "Clear it", "Nothing wrong: the score is released for marking."],
          ["REFERRED", "Refer to the exam misconduct panel", "The score stays held until the panel decides."],
        ]
      : [
          ["CLEARED", "The panel cleared the student", "The score is released for marking."],
          ["MARK_ZERO", "The panel marked the exam zero", "The exam scores 0."],
        ];
  return (
    <>
      <Button leadingIcon={kind === "decision" ? "fact_check" : "edit_note"} onClick={() => { act.reset(); setNote(""); setOpen(true); }}>
        {kind === "decision" ? "Decide" : "Record the panel's outcome"}
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title={kind === "decision" ? `Decide on ${d.student.fullName}'s sitting` : "Record the panel's outcome"}
        description={`${d.course.code} · ${d.student.matricNumber} · ${d.flags.map((x) => x.label).join(" · ") || "no flags"}`}
        busy={!!act.busy}
        onSubmit={async () => {
          const r = await act.run<SittingDetail>("save", "POST", `/exam/proctoring/sittings/${d.id}/${kind}`, kind === "decision" ? { decision: choice, note } : { outcome: choice, note });
          if (r.ok) {
            setOpen(false);
            // the button goes once decided, so the message rides in the address (?done=)
            const msg = kind === "decision" ? (choice === "CLEARED" ? "Cleared · the student is told and the score is released" : "Referred to the panel · the score stays held") : "Outcome saved · the student is told in the app";
            router.replace(`${window.location.pathname}?done=${encodeURIComponent(msg)}`, { scroll: false });
            router.refresh();
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "save"}>
              {kind === "decision" ? "Save decision" : "Save outcome"}
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-label text-ink">{kind === "decision" ? "Your decision" : "The panel's outcome"}</legend>
          {options.map(([v, label, hint]) => (
            <label key={v} className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 ${choice === v ? "border-2 border-brand bg-brand-subtle" : "border-line"}`}>
              <input type="radio" name="choice" value={v} checked={choice === v} onChange={() => setChoice(v)} className="mt-1 size-5 accent-[var(--brand)]" />
              <span className="flex flex-col">
                <span className="text-label-lg text-ink">{label}</span>
                <span className="text-body-sm text-ink-2">{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <TextArea label="Note (what you saw)" value={note} onChange={(e) => setNote(e.target.value)} error={act.fields.note} rows={4} hint="Kept on the record. The student gets a short summary and how to appeal." />
      </Panel>
    </>
  );
}

/** PR-02 photos, and PR-02d one photo large with Previous and Next. Links last 10 minutes: reload the page for fresh ones. */
export function PhotoGrid({ photos }: { photos: SittingDetail["photos"] }) {
  const [at, setAt] = useState<number | null>(null);
  const p = at == null ? null : photos[at];
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {photos.map((x, i) => (
          <li key={x.id}>
            <button type="button" onClick={() => setAt(i)} disabled={!x.url} aria-label={`Photo ${i + 1} of ${photos.length}, ${timeLabel(x.takenAt, true)}`} className="flex w-full flex-col gap-1 text-left">
              {x.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={x.url} alt="" className="aspect-[4/3] w-full rounded-md bg-subtle object-cover" />
              ) : (
                <span className="flex aspect-[4/3] w-full items-center justify-center rounded-md bg-subtle text-body-sm text-ink-2">Deleted</span>
              )}
              <span className="font-mono text-body-sm text-ink-2">{timeLabel(x.takenAt, true)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Panel open={p != null} onClose={() => setAt(null)} width="lg" title={p ? `Photo ${at! + 1} of ${photos.length}` : ""} description={p ? `${timeLabel(p.takenAt, true)} · ${Math.round(p.sizeBytes / 1024)} KB` : undefined}>
        {p?.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.url} alt={`Camera photo taken at ${timeLabel(p.takenAt, true)}`} className="max-h-[60dvh] w-full rounded-md bg-subtle object-contain" />
        ) : null}
        <div className="flex justify-between gap-2">
          <Button variant="secondary" leadingIcon="chevron_left" disabled={!at} onClick={() => setAt((i) => (i ? i - 1 : i))}>
            Previous photo
          </Button>
          <Button variant="secondary" trailingIcon="chevron_right" disabled={at == null || at >= photos.length - 1} onClick={() => setAt((i) => (i != null && i < photos.length - 1 ? i + 1 : i))}>
            Next photo
          </Button>
        </div>
      </Panel>
    </>
  );
}
