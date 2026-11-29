"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { uploadFile, useAction } from "@/lib/use-action";
import type { AttendanceRow, CsvResult, LiveClass, NameToCheck } from "@/lib/types-b4";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { RadioCards } from "./bits";

/** Export, refresh from Meet, and the participant CSV upload (any mode; the only way for a pasted-link class). */
export function AttendanceTools({ c, hasData }: { c: LiveClass; hasData: boolean }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {hasData ? (
          <a href={`/api/v1/live/classes/${c.id}/attendance.csv`} className="inline-flex h-12 items-center gap-2 rounded-md border-[1.5px] border-brand bg-surface px-4 text-label text-brand hover:bg-brand-subtle md:h-10">
            <Icon name="download" /> Export CSV
          </a>
        ) : null}
        {c.mode === "GOOGLE_MEET" && c.canEdit ? (
          <Button
            variant="secondary"
            leadingIcon="refresh"
            loading={act.busy === "refresh"}
            onClick={async () => {
              setFlash(null);
              const r = await act.run("refresh", "POST", `/live/classes/${c.id}/attendance/refresh`);
              if (r.ok) {
                setFlash("Asked Meet again. New names show here when Meet has them.");
                router.refresh();
              }
            }}
          >
            Ask Meet again
          </Button>
        ) : null}
        {c.canEdit ? (
          <Button variant={c.mode === "LINK" && !hasData ? "primary" : "secondary"} leadingIcon="upload_file" onClick={() => setOpen(true)}>
            Upload participant list
          </Button>
        ) : null}
      </div>
      {flash ? <p className="text-body-sm text-success-ink">{flash}</p> : null}
      {act.error ? <p className="text-body-sm text-danger">{act.error.message}</p> : null}
      {open ? <CsvPanel c={c} replaces={hasData} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

const FORMATS = [
  ["Microsoft Teams", "Attendance report: Name, First Join, Last Leave, In-Meeting Duration (or the older Full Name, User Action, Timestamp log)"],
  ["Zoom", "Participants: Name (Original Name), Join Time, Leave Time, Duration (Minutes)"],
  ["Google Meet", "Attendance (Workspace): First name, Last name, Duration, Time joined, Time exited"],
  ["A plain sheet", "Any CSV with a name column and minutes or join and leave times"],
];

function CsvPanel({ c, replaces, onClose }: { c: LiveClass; replaces: boolean; onClose: () => void }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CsvResult | null>(null);
  async function submit() {
    if (!file) return;
    setBusy(true);
    setError(null);
    const up = await uploadFile(`/live/classes/${c.id}/attendance/uploads`, new File([file], file.name, { type: file.type || "text/csv" }));
    if (!up.ok) {
      setBusy(false);
      return setError(up.message);
    }
    const r = await api<CsvResult>("POST", `/live/classes/${c.id}/attendance/csv`, { key: up.key, fileName: file.name });
    setBusy(false);
    if (!r.ok) return setError(r.error.message ?? "We could not read that file. Upload the participant list exported from Meet, Teams or Zoom as CSV.");
    setResult(r.data);
    router.refresh();
  }
  return (
    <Panel
      open
      onClose={onClose}
      variant="sheet"
      title="Upload the participant list"
      description="Export the participant or attendance list from the meeting as CSV and upload it here. We match names by the matric number at the end (Adeola Okafor 24/0153)."
      busy={busy}
      onSubmit={() => (result ? onClose() : void submit())}
      footer={
        result ? (
          <Button type="submit">Done</Button>
        ) : (
          <>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} disabled={!file}>
              Upload and match
            </Button>
          </>
        )
      }
    >
      {result ? (
        <Banner tone="success" title={result.message}>
          {result.namesToCheck ? "Match the names we could not place under Names to check." : "Every name matched a student."}
        </Banner>
      ) : (
        <>
          {error ? <Banner tone="danger" title={error} /> : null}
          {replaces ? <Banner tone="info" title="This replaces the attendance you have now">Rows you changed by hand keep your change.</Banner> : null}
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-line-strong p-6 text-center hover:bg-subtle">
            <Icon name="upload_file" size={32} className="text-brand" />
            <span className="text-label-lg text-ink">{file ? file.name : "Choose the CSV file"}</span>
            <span className="text-body-sm text-ink-2">{file ? `${Math.max(1, Math.round(file.size / 1024))} KB` : "CSV, comma, tab or semicolon separated · up to 5 MB"}</span>
            <input type="file" accept=".csv,text/csv,text/plain,.txt" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <div className="flex flex-col gap-2">
            <p className="text-label text-ink">Files we read</p>
            <ul className="flex flex-col gap-2">
              {FORMATS.map(([k, v]) => (
                <li key={k} className="rounded-md bg-subtle p-3">
                  <p className="text-label text-ink">{k}</p>
                  <p className="text-body-sm text-ink-2">{v}</p>
                </li>
              ))}
            </ul>
            <p className="text-body-sm text-ink-2">Present = 30 minutes or more in total. Several joins add up.</p>
          </div>
        </>
      )}
    </Panel>
  );
}

/** LC-06b / LC-06e: names that did not match a student: pick the student, or set aside as "Not a student". */
export function NamesToCheck({ c, names, everyone = [] }: { c: LiveClass; names: NameToCheck[]; everyone?: { studentId: string; fullName: string; matricNumber: string }[] }) {
  const router = useRouter();
  const act = useAction();
  const open = names.filter((n) => n.state === "UNMATCHED");
  const [picks, setPicks] = useState<Record<string, string>>(() => Object.fromEntries(open.map((n) => [n.id, n.suggestions.length === 1 ? n.suggestions[0].studentId : ""])));
  const [flash, setFlash] = useState<string | null>(null);
  const chosen = Object.entries(picks).filter(([id, s]) => s && open.some((n) => n.id === id));
  if (!open.length && !flash) return null;
  return (
    <section aria-labelledby="names" className="flex flex-col gap-3 rounded-lg border border-warning bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Icon name="person_search" className="text-warning" />
        <h2 id="names" className="flex-1 text-h4 text-ink">
          Names to check ({open.length})
        </h2>
      </div>
      {flash ? <Banner tone="success" title={flash} /> : null}
      {act.error ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
      {open.length ? (
        <>
          <p className="text-body text-ink-2">These people joined without a matric number we know. Pick who each one is, or set them aside.</p>
          <ul className="flex flex-col divide-y divide-line">
            {open.map((n) => (
              <li key={n.id} className="flex flex-col gap-2 py-3 md:flex-row md:items-end md:gap-4">
                <div className="flex min-w-0 flex-col md:w-56">
                  <p className="text-label-lg text-ink">&quot;{n.name}&quot;</p>
                  <p className="text-body-sm text-ink-2">
                    {n.minutes} min in class{n.joinedLabel ? ` · joined ${n.joinedLabel}` : ""}
                  </p>
                </div>
                {c.canEdit ? (
                  <>
                    <SelectField label="This is" value={picks[n.id] ?? ""} onChange={(e) => setPicks({ ...picks, [n.id]: e.target.value })} className="md:flex-1">
                      <option value="">Choose a student…</option>
                      {n.suggestions.length ? (
                        <optgroup label="Names like this">
                          {n.suggestions.map((s) => (
                            <option key={s.studentId} value={s.studentId}>
                              {s.fullName} · {s.matricNumber}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                      {everyone.length ? (
                        <optgroup label="Everyone in the class">
                          {everyone
                            .filter((p) => !n.suggestions.some((s) => s.studentId === p.studentId))
                            .map((p) => (
                              <option key={p.studentId} value={p.studentId}>
                                {p.fullName} · {p.matricNumber}
                              </option>
                            ))}
                        </optgroup>
                      ) : null}
                    </SelectField>
                    <Button
                      size="sm"
                      variant="ghost"
                      leadingIcon="person_off"
                      loading={act.busy === `d-${n.id}`}
                      onClick={async () => {
                        const r = await act.run(`d-${n.id}`, "POST", `/live/classes/${c.id}/attendance/names/${n.id}/dismiss`);
                        if (r.ok) {
                          setFlash(`"${n.name}" set aside as not a student`);
                          router.refresh();
                        }
                      }}
                    >
                      Not a student
                    </Button>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
          {c.canEdit ? (
            <Button
              className="w-fit"
              disabled={!chosen.length}
              loading={act.busy === "match"}
              onClick={async () => {
                const r = await act.run<{ matched: number; message: string }>("match", "POST", `/live/classes/${c.id}/attendance/names/match`, { matches: chosen.map(([nameId, studentId]) => ({ nameId, studentId })) });
                if (r.ok) {
                  setFlash(r.data.message);
                  router.refresh();
                }
              }}
            >
              {chosen.length ? `Save ${chosen.length} match${chosen.length === 1 ? "" : "es"}` : "Save matches"}
            </Button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

/** LC-06c / LC-06d: change one student's attendance with a reason (audited; later Meet or CSV data never overwrite it). */
export function ChangeButton({ c, row }: { c: LiveClass; row: AttendanceRow }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"PRESENT" | "ABSENT">(row.status === "PRESENT" ? "ABSENT" : "PRESENT");
  const [reason, setReason] = useState("");
  if (!c.canEdit) return null;
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Change
      </Button>
      {open ? (
        <Panel
          open
          onClose={() => setOpen(false)}
          width="sm"
          title={`Change ${row.fullName}'s attendance`}
          description={`${row.matricNumber} · ${row.minutes ? `${row.minutes} min in class` : "not seen in the class"} · now ${row.statusLabel}`}
          busy={act.busy !== null}
          onSubmit={async () => {
            const r = await act.run("save", "PUT", `/live/classes/${c.id}/attendance/${row.studentId}`, { status, reason: reason.trim() });
            if (r.ok) {
              setOpen(false);
              router.refresh();
            }
          }}
          footer={
            <>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={act.busy === "save"} disabled={reason.trim().length < 3}>
                Save change
              </Button>
            </>
          }
        >
          {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
          <RadioCards
            legend="New status"
            name="status"
            value={status}
            onChange={setStatus}
            options={[
              { value: "PRESENT", label: "Present" },
              { value: "ABSENT", label: "Absent" },
            ]}
          />
          <TextArea label="Reason" value={reason} maxLength={300} rows={3} onChange={(e) => setReason(e.target.value)} placeholder="Joined on her sister's phone under another name." hint="Required. Kept with the change and in the audit log." error={act.fields.reason} />
        </Panel>
      ) : null}
    </>
  );
}
