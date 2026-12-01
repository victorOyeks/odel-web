"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { fromLocalInput, lagosLabel } from "@/lib/b8";
import { formatDate } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import type { Extension, StudentRef, SubmissionPage } from "@/lib/types-b8";
import { Toast } from "@/components/b7/client-bits";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

const TONE = { REQUESTED: "warning", APPROVED: "success", DECLINED: "neutral" } as const;
const LABEL = { REQUESTED: "Waiting", APPROVED: "Approved", DECLINED: "Declined" } as const;

/** The last day a new date may be (7 days after today), as YYYY-MM-DD in Lagos. */
const latestDay = () => new Date(Date.now() + 7 * 86_400_000 + 3_600_000).toISOString().slice(0, 10);

/** MK-04 requests for more time and MK-04b decide one (approve, approve another date, decline); grant one without a request. */
export function Extensions({ assessmentId, items, canDecide }: { assessmentId: string; items: Extension[]; canDecide: boolean }) {
  const [deciding, setDeciding] = useState<Extension | null>(null);
  const [granting, setGranting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <Toast text={toast} onClose={() => setToast(null)} />
      <p className="text-body text-ink-2">Students can ask up to 7 days after the due date. A new date can be up to 7 days after you approve. The student is told by email and in the app.</p>
      {canDecide ? (
        <div className="flex justify-end">
          <Button variant="secondary" leadingIcon="more_time" onClick={() => setGranting(true)}>
            Give more time
          </Button>
        </div>
      ) : null}
      {items.length ? (
        <ul className="flex flex-col gap-3">
          {items.map((e) => (
            <li key={e.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1 text-label-lg text-ink">{e.student.fullName}</span>
                <Badge tone={TONE[e.status]}>{LABEL[e.status]}</Badge>
              </div>
              <span className="text-body-sm text-ink-2">{`${e.student.matricNumber}${e.student.centreName ? ` · ${e.student.centreName}` : ""}${e.askedAt ? ` · asked ${lagosLabel(e.askedAt)}` : ""}${e.askedFor ? ` · for ${formatDate(e.askedFor, false)}` : ""}`}</span>
              {e.reason ? <p className="text-body text-ink">{e.reason}</p> : null}
              {e.status === "APPROVED" && e.newDueAt ? <p className="text-body text-success-ink">{`New due time ${e.newDueAtLabel ?? lagosLabel(e.newDueAt)}${e.decidedBy ? ` · ${e.decidedBy}` : ""}`}</p> : null}
              {e.note ? <p className="text-body-sm text-ink-2">{`Note: ${e.note}`}</p> : null}
              {canDecide && e.status === "REQUESTED" ? (
                <Button size="sm" className="w-fit" onClick={() => setDeciding(e)}>
                  Decide
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <section className="rounded-lg border border-line bg-surface p-8 text-center">
          <p className="text-h4 text-ink">No requests for more time</p>
        </section>
      )}
      {deciding ? <Decide e={deciding} onClose={() => setDeciding(null)} onDone={(t) => { setDeciding(null); setToast(t); }} /> : null}
      {granting ? <Grant assessmentId={assessmentId} onClose={() => setGranting(false)} onDone={(t) => { setGranting(false); setToast(t); }} /> : null}
    </div>
  );
}

function Decide({ e, onClose, onDone }: { e: Extension; onClose: () => void; onDone: (text: string) => void }) {
  const router = useRouter();
  const act = useAction();
  const [decision, setDecision] = useState<"APPROVE" | "APPROVE_OTHER_DATE" | "DECLINE">(e.askedFor ? "APPROVE" : "APPROVE_OTHER_DATE");
  const [date, setDate] = useState(e.askedFor ?? "");
  const [note, setNote] = useState("");

  async function save() {
    const body = { decision, note: note.trim() || undefined, ...(decision === "APPROVE_OTHER_DATE" ? { newDueAt: fromLocalInput(`${date}T23:59`) } : {}) };
    const r = await act.run<Extension>("save", "PUT", `/assessments/extensions/${e.id}`, body);
    if (r.ok) {
      onDone(decision === "DECLINE" ? `Declined · ${e.student.fullName} has been told` : `More time given until ${r.data.newDueAtLabel ?? lagosLabel(r.data.newDueAt)} · ${e.student.fullName} has been told`);
      router.refresh();
    }
  }

  return (
    <Panel
      open
      onClose={onClose}
      title={`Decide · ${e.student.fullName}`}
      description={e.reason}
      onSubmit={save}
      busy={act.busy === "save"}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            Save decision
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message} /> : null}
      <fieldset className="flex flex-col gap-2">
        <legend className="text-label text-ink">Decision</legend>
        {(
          [
            ...(e.askedFor ? [["APPROVE", `Approve ${formatDate(e.askedFor, false)}, the date asked for`] as const] : []),
            ["APPROVE_OTHER_DATE", "Approve a different date"] as const,
            ["DECLINE", "Decline"] as const,
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="flex min-h-12 cursor-pointer items-center gap-3 md:min-h-10">
            <input type="radio" name="decision" className="size-5 accent-[var(--brand)]" checked={decision === value} onChange={() => setDecision(value)} />
            <span className="text-body-lg text-ink">{label}</span>
          </label>
        ))}
      </fieldset>
      {decision === "APPROVE_OTHER_DATE" ? <TextField label="New due date (11:59 pm)" type="date" value={date} max={latestDay()} onChange={(ev) => setDate(ev.target.value)} error={act.fields.newDueAt} hint={`Up to ${formatDate(latestDay(), false)}`} /> : null}
      <TextArea label="Note to the student (optional)" value={note} onChange={(ev) => setNote(ev.target.value)} />
    </Panel>
  );
}

function Grant({ assessmentId, onClose, onDone }: { assessmentId: string; onClose: () => void; onDone: (text: string) => void }) {
  const router = useRouter();
  const act = useAction();
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<StudentRef[]>([]);
  const [student, setStudent] = useState<StudentRef | null>(null);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (search.trim().length < 2) return;
    let live = true;
    const t = window.setTimeout(async () => {
      const r = await api<SubmissionPage>("GET", `/assessments/${assessmentId}/submissions?q=${encodeURIComponent(search.trim())}&size=10`);
      if (live && r.ok) setFound(r.data.items.map((x) => x.student));
    }, 300);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [search, assessmentId]);

  async function save() {
    if (!student) {
      act.setFields({ studentId: "Choose the student." });
      return;
    }
    const r = await act.run<Extension>("save", "POST", `/assessments/${assessmentId}/extensions`, { studentId: student.id, newDueAt: date ? fromLocalInput(`${date}T23:59`) : undefined, reason });
    if (r.ok) {
      onDone(`More time given to ${student.fullName} until ${r.data.newDueAtLabel ?? lagosLabel(r.data.newDueAt)}`);
      router.refresh();
    }
  }

  return (
    <Panel
      open
      onClose={onClose}
      title="Give more time"
      description="For one student, without a request."
      onSubmit={save}
      busy={act.busy === "save"}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            Give more time
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message} /> : null}
      {student ? (
        <p className="flex items-center gap-2 text-body-lg text-ink">
          <span className="flex-1">{`${student.fullName} · ${student.matricNumber}`}</span>
          <Button variant="ghost" size="sm" type="button" onClick={() => setStudent(null)}>
            Change
          </Button>
        </p>
      ) : (
        <>
          <TextField label="Student" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or matric number" error={act.fields.studentId} />
          <ul className="flex flex-col divide-y divide-line">
            {(search.trim().length >= 2 ? found : []).map((s) => (
              <li key={s.id}>
                <button type="button" className="flex min-h-12 w-full items-center gap-2 px-2 text-left hover:bg-subtle" onClick={() => setStudent(s)}>
                  <span className="flex-1 text-body text-ink">{s.fullName}</span>
                  <span className="font-mono text-body-sm text-ink-2">{s.matricNumber}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <TextField label="New due date (11:59 pm)" type="date" value={date} max={latestDay()} onChange={(e) => setDate(e.target.value)} error={act.fields.newDueAt} hint={`Up to ${formatDate(latestDay(), false)}`} />
      <TextArea label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} />
    </Panel>
  );
}
