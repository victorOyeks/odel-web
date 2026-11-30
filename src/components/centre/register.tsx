"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/cn";
import { MARK_LABEL, MARK_TONE, SOURCE_LABEL } from "@/lib/b7";
import type { Attendance, Mark } from "@/lib/types-b7";
import { DownloadButton, Toast } from "@/components/b7/client-bits";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";

type Local = { mark: Mark; script: boolean; at: string };
interface Draft {
  marks: Record<string, Local>;
  /** marks made while offline, sent as one batch when the connection is back */
  pending: { batchId: string; ids: string[]; save: boolean } | null;
}
const KEY = (id: string) => `odel-register-${id}`;
function readDraft(id: string): Draft {
  try {
    const raw = window.localStorage.getItem(KEY(id));
    if (raw) return JSON.parse(raw) as Draft;
  } catch {
    // private window or blocked storage: the register still works, only nothing is kept on the device
  }
  return { marks: {}, pending: null };
}
function writeDraft(id: string, d: Draft) {
  try {
    if (!Object.keys(d.marks).length && !d.pending) window.localStorage.removeItem(KEY(id));
    else window.localStorage.setItem(KEY(id), JSON.stringify(d));
  } catch {
    // see readDraft
  }
}

/**
 * CD-06 mark attendance (Present / Late / Absent / Not marked; CD-06e paper exam: Present / Absent and script collected),
 * CD-06d "some not marked", CD-06b offline (marks kept on this device, sent as one batch when back), CD-05d the saved register
 * with corrections and a reason.
 */
export function Register({ initial, canWrite, centreQ }: { initial: Attendance; canWrite: boolean; centreQ: string }) {
  const router = useRouter();
  const [d, setD] = useState(initial);
  const s = d.session;
  const id = s.id;
  const paper = s.kind === "PAPER_EXAM";
  const readOnly = !canWrite || s.saved || s.status === "CANCELLED" || s.when === "PAST";
  const [draft, setDraft] = useState<Draft>({ marks: {}, pending: null });
  const [online, setOnline] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ count: number; names: string[] } | null>(null);
  const [fix, setFix] = useState<{ studentId: string; name: string; mark: string } | null>(null);
  const [reason, setReason] = useState("");
  const act = useAction();
  const setError = act.setError;
  const sending = useRef(false);

  const reload = useCallback(async () => {
    const r = await api<Attendance>("GET", `/centre/sessions/${id}/attendance`);
    if (r.ok) setD(r.data);
  }, [id]);

  const setAndKeep = useCallback(
    (next: Draft) => {
      setDraft(next);
      writeDraft(id, next);
    },
    [id],
  );

  // Send what was marked offline, once, with the batch id the browser made (the server answers the same batch only once).
  const flush = useCallback(
    async (dr: Draft) => {
      if (!dr.pending || sending.current) return;
      sending.current = true;
      const marks = dr.pending.ids.filter((sid) => dr.marks[sid]).map((sid) => ({ studentId: sid, mark: dr.marks[sid].mark, markedAt: dr.marks[sid].at, scriptCollected: dr.marks[sid].script }));
      const r = await api<{ message: string; applied: number }>("POST", `/centre/sessions/${id}/attendance/offline`, { batchId: dr.pending.batchId, marks, save: dr.pending.save });
      sending.current = false;
      if (r.ok) {
        const rest = { ...dr.marks };
        for (const sid of dr.pending.ids) delete rest[sid];
        const saved = dr.pending.save;
        setAndKeep({ marks: saved ? {} : rest, pending: null });
        setToast(r.data.message || "Back online · attendance sent");
        await reload();
        if (saved) router.refresh();
      } else if (r.status !== 0) {
        setToast(null);
        setError(r.error);
      }
    },
    [id, reload, router, setAndKeep, setError],
  );

  useEffect(() => {
    const dr = readDraft(id);
    // what this device kept from before (a reload, or marks made offline)
    const first = window.setTimeout(() => {
      setDraft(dr);
      setOnline(navigator.onLine);
      if (navigator.onLine && dr.pending) void flush(dr);
    }, 0);
    const on = () => {
      setOnline(true);
      void flush(readDraft(id));
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [id, flush]);

  // While check-in is open the QR marks students in: read the register every 8 seconds.
  useEffect(() => {
    if (readOnly || !s.checkIn.open || !online) return;
    const t = window.setInterval(reload, 8000);
    return () => window.clearInterval(t);
  }, [readOnly, s.checkIn.open, online, reload]);

  const current = (sid: string): { mark: Mark; script: boolean } => {
    const l = draft.marks[sid];
    if (l) return l;
    const row = d.items.find((x) => x.studentId === sid);
    return { mark: row?.mark ?? null, script: !!row?.scriptCollected };
  };
  const mark = (sid: string, m: Mark, script?: boolean) => {
    const prev = current(sid);
    const next: Draft = { marks: { ...draft.marks, [sid]: { mark: m, script: script ?? prev.script, at: new Date().toISOString() } }, pending: draft.pending };
    if (!navigator.onLine) next.pending = { batchId: draft.pending?.batchId ?? crypto.randomUUID(), ids: [...new Set([...(draft.pending?.ids ?? []), sid])], save: draft.pending?.save ?? false };
    setAndKeep(next);
  };

  const counts = { present: 0, late: 0, absent: 0, none: 0 };
  for (const row of d.items) {
    const m = current(row.studentId).mark;
    if (m === "PRESENT") counts.present++;
    else if (m === "LATE") counts.late++;
    else if (m === "ABSENT") counts.absent++;
    else counts.none++;
  }

  async function save(notMarked: "ASK" | "ABSENT" | "LEAVE") {
    if (!navigator.onLine) {
      const ids = d.items.map((x) => x.studentId).filter((sid) => draft.marks[sid]);
      setAndKeep({ ...draft, pending: { batchId: draft.pending?.batchId ?? crypto.randomUUID(), ids: [...new Set([...(draft.pending?.ids ?? []), ...ids])], save: true } });
      setToast("You are offline. The register is kept on this device and saved when you are back online.");
      return;
    }
    const marks = d.items.map((row) => ({ studentId: row.studentId, mark: current(row.studentId).mark, ...(paper ? { scriptCollected: current(row.studentId).script } : {}) }));
    const r = await act.run<{ message: string }>("save", "PUT", `/centre/sessions/${id}/attendance`, { marks, notMarked });
    if (r.ok) {
      setAsk(null);
      setAndKeep({ marks: {}, pending: null });
      router.push(`/staff/centre/sessions?${new URLSearchParams({ ...(centreQ ? Object.fromEntries(new URLSearchParams(centreQ)) : {}), done: r.data.message, when: "ALL" })}`);
      return;
    }
    if (r.status === 409 && r.error.error === "some_not_marked") {
      // the API puts the extra facts beside error and message
      const e = r.error as unknown as { notMarked?: number; names?: string[]; extra?: { notMarked: number; names: string[] } };
      const extra = e.extra ?? (e.notMarked != null ? { notMarked: e.notMarked, names: e.names ?? [] } : undefined);
      act.setError(null);
      setAsk({ count: extra?.notMarked ?? counts.none, names: extra?.names ?? [] });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Toast text={toast} onClose={() => setToast(null)} />
      {!online ? (
        <Banner tone="offline" title="You are offline">
          Keep marking. Your marks are kept on this device and sent when you are back online.
        </Banner>
      ) : draft.pending ? (
        <Banner tone="info" title="Sending the marks made offline…" />
      ) : null}
      {act.error ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
      {s.status === "CANCELLED" ? <Banner tone="warning" title={`Cancelled · ${s.cancelReason ?? ""}`} /> : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="status" aria-label="Counts">
        {[
          ["Present", counts.present, "text-success-ink"],
          ["Late", counts.late, "text-warning-ink"],
          ["Absent", counts.absent, "text-danger"],
          ["Not marked", counts.none, "text-ink-2"],
        ].map(([l, v, cls]) => (
          <div key={l as string} className="rounded-lg border border-line bg-surface p-3">
            <p className="text-label-sm text-ink-2">{l}</p>
            <p className={cn("font-mono text-h3 tabular-nums", cls as string)}>{v}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!readOnly ? (
          <>
            <Button leadingIcon="check" loading={act.busy === "save"} onClick={() => save("ASK")}>
              {online ? "Save attendance" : "Save when back online"}
            </Button>
            {s.kind === "TUTORIAL" ? (
              <ButtonLink href={`/staff/centre/sessions/${id}/check-in${centreQ ? `?${centreQ}` : ""}`} variant="secondary" leadingIcon="devices">
                {s.checkIn.open ? `Check-in QR · ${s.checkIn.checkedIn} in` : "Open check-in QR"}
              </ButtonLink>
            ) : null}
            <span className="text-body-sm text-ink-2">{Object.keys(draft.marks).length ? "Kept on this device as you go · press Save when you finish" : "Tap a mark for each student"}</span>
          </>
        ) : null}
        <span className="flex-1" />
        <DownloadButton path={`/centre/sessions/${id}/attendance/export?format=pdf`} label="Export PDF" icon="picture_as_pdf" onDone={setToast} />
        <DownloadButton path={`/centre/sessions/${id}/attendance/export?format=xlsx`} label="Excel" onDone={setToast} />
      </div>

      <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface" aria-label="Register">
        {d.items.map((row) => {
          const cur = current(row.studentId);
          return (
            <li key={row.studentId} className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-label-lg text-ink">{row.fullName}</span>
                <span className="font-mono text-body-sm text-ink-2">
                  {row.matricNumber}
                  {row.source && !draft.marks[row.studentId] ? ` · ${SOURCE_LABEL[row.source] ?? row.source}${row.markedBy ? ` · ${row.markedBy}` : ""}${row.markedAt ? ` · ${new Date(row.markedAt).toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" })}` : ""}` : ""}
                </span>
              </div>
              {readOnly ? (
                <div className="flex items-center gap-2">
                  {cur.mark ? <Badge tone={MARK_TONE[cur.mark]}>{MARK_LABEL[cur.mark]}</Badge> : <Badge tone="neutral">Not marked</Badge>}
                  {paper && row.scriptCollected ? <Badge tone="info">Script collected</Badge> : null}
                  {canWrite && s.status !== "CANCELLED" && (s.saved || s.when === "PAST") ? (
                    <Button size="sm" variant="ghost" onClick={() => { act.reset(); setReason(""); setFix({ studentId: row.studentId, name: row.fullName, mark: cur.mark === "PRESENT" ? "ABSENT" : "PRESENT" }); }}>
                      Correct<span className="sr-only"> {row.fullName}</span>
                    </Button>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <div role="radiogroup" aria-label={`Mark ${row.fullName}`} className="inline-flex overflow-hidden rounded-md border border-line-strong">
                    {(paper ? (["PRESENT", "ABSENT"] as const) : (["PRESENT", "LATE", "ABSENT"] as const)).map((m) => (
                      <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={cur.mark === m}
                        onClick={() => mark(row.studentId, cur.mark === m ? null : m)}
                        className={cn(
                          "min-h-12 border-l border-line-strong px-3 text-label first:border-l-0 md:min-h-9",
                          cur.mark === m ? (m === "PRESENT" ? "bg-success text-white" : m === "LATE" ? "bg-warning text-white" : "bg-danger text-white") : "bg-surface text-ink hover:bg-subtle",
                        )}
                      >
                        {MARK_LABEL[m]}
                      </button>
                    ))}
                  </div>
                  {paper ? <Checkbox label="Script collected" checked={cur.script} onChange={(e) => mark(row.studentId, cur.mark, e.target.checked)} className="min-h-0 py-0" /> : null}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {d.refused.length ? (
        <section className="rounded-lg border border-line bg-surface p-4">
          <h2 className="text-h4 text-ink">Tried to check in but not on the list</h2>
          <ul className="mt-2 flex flex-col gap-1 text-body text-ink-2">
            {d.refused.map((r, i) => (
              <li key={i}>
                {r.name} {r.matricNumber ? `· ${r.matricNumber}` : ""} · not on this list
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {d.corrections.length ? (
        <section className="rounded-lg border border-line bg-surface p-4">
          <h2 className="text-h4 text-ink">Corrections</h2>
          <ul className="mt-2 flex flex-col gap-2 text-body">
            {d.corrections.map((x, i) => (
              <li key={i}>
                <span className="font-semibold text-ink">{x.fullName}</span>: {x.from ? MARK_LABEL[x.from] : "Not marked"} → {x.to ? MARK_LABEL[x.to] : "Not marked"} · “{x.reason}” · {x.by} · {x.atLabel}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Dialog
        open={!!ask}
        onClose={() => setAsk(null)}
        icon="warning"
        alert
        title={`${ask?.count ?? 0} student${ask?.count === 1 ? " is" : "s are"} not marked`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setAsk(null)}>
              Go back
            </Button>
            <Button variant="secondary" loading={act.busy === "save"} onClick={() => save("LEAVE")}>
              Leave them not marked
            </Button>
            <Button loading={act.busy === "save"} onClick={() => save("ABSENT")}>
              Mark them absent
            </Button>
          </>
        }
      >
        <p>Mark them absent, or go back and mark them.</p>
        {ask?.names.length ? <p className="mt-2 text-body-sm text-ink-2">{ask.names.slice(0, 8).join(", ")}{ask.names.length > 8 ? ` and ${ask.names.length - 8} more` : ""}</p> : null}
      </Dialog>

      <Panel
        open={!!fix}
        onClose={() => setFix(null)}
        title={`Correct attendance · ${fix?.name ?? ""}`}
        description="The change is kept with your name, the time and the reason."
        busy={act.busy === "fix"}
        onSubmit={async () => {
          if (!fix) return;
          const r = await act.run<Attendance>("fix", "POST", `/centre/sessions/${id}/attendance/corrections`, { studentId: fix.studentId, mark: fix.mark, reason });
          if (r.ok) {
            setD(r.data);
            setFix(null);
            setToast(`Attendance corrected · ${fix.name} is now ${MARK_LABEL[fix.mark].toLowerCase()}`);
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setFix(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "fix"}>
              Save correction
            </Button>
          </>
        }
      >
        {act.error && !act.fields.reason ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
        <SelectField label="New mark" value={fix?.mark ?? "PRESENT"} onChange={(e) => setFix((f) => (f ? { ...f, mark: e.target.value } : f))}>
          <option value="PRESENT">Present</option>
          {!paper ? <option value="LATE">Late</option> : null}
          <option value="ABSENT">Absent</option>
        </SelectField>
        <TextArea label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} rows={3} required hint="For example: arrived after the register was taken." />
      </Panel>
      <p className="text-body-sm text-ink-2">
        <Link href={`/staff/centre/sessions${centreQ ? `?${centreQ}` : ""}`} className="text-brand hover:underline">
          Back to in-person sessions
        </Link>
      </p>
    </div>
  );
}
