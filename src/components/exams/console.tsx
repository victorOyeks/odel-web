"use client";

// CO-04 … CO-06b the exam-day console: every seat live (not started / in progress / offline / submitted / absent), start
// and end with confirms, pause and resume the room, extra time for the room or one candidate (E-31), move a candidate
// (E-30), end one candidate's exam, incidents, mark absent, the hall link for every computer, setting up and removing the
// room's hall computers, the session report.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import { INCIDENT_KINDS, SEAT_LABEL, SEAT_TONE, mmss, nameOf } from "@/lib/b5";
import type { ConsoleSeat, ConsoleView, SessionReport } from "@/lib/types-b5";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/text-field";
import { cn } from "@/lib/cn";
import { HallComputersCard } from "./hall-computers";

type Filter = "ALL" | "WRITING" | "OFFLINE" | "NOT_STARTED" | "SUBMITTED" | "ABSENT";

const noSubscribe = () => () => {};

export function Console({ initial }: { initial: ConsoleView }) {
  const act = useAction();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [seat, setSeat] = useState<ConsoleSeat | null>(null);
  const [dialog, setDialog] = useState<"start" | "end" | "pause" | "extra" | "incident" | null>(null);
  const [report, setReport] = useState<SessionReport | null>(null);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [copied, setCopied] = useState(false);
  const [stale, setStale] = useState(false);
  const live = v.status !== "ENDED";

  const refresh = useCallback(async () => {
    const r = await api<ConsoleView>("GET", `/cbt/console/sittings/${v.id}`);
    if (r.ok) {
      setV(r.data);
      setStale(false);
    } else setStale(true);
  }, [v.id]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [live, refresh]);
  useEffect(() => {
    if (live) return;
    let alive = true;
    api<SessionReport>("GET", `/cbt/console/sittings/${v.id}/report`).then((r) => alive && r.ok && setReport(r.data));
    return () => {
      alive = false;
    };
  }, [live, v.id]);

  async function call(key: string, path: string, body?: unknown, after?: (d: ConsoleView) => void) {
    const r = await act.run<ConsoleView & { message?: string }>(key, "POST", path, body);
    if (r.ok) {
      if (r.data && "tiles" in r.data) setV(r.data);
      if (r.data?.message) setMsg(r.data.message);
      after?.(r.data);
      setDialog(null);
      await refresh();
      return true;
    }
    return false;
  }

  // The address bar's origin is known only in the browser; the server renders the path, and hydration then fills the origin in without a mismatch.
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const hallUrl = `${origin}${v.hallLink}`;
  const t = v.tiles;
  const states: Record<Filter, string[]> = { ALL: [], WRITING: ["WRITING", "SIGNED_IN", "PAUSED"], OFFLINE: ["OFFLINE", "AWAITING_SYNC"], NOT_STARTED: ["SEATED"], SUBMITTED: ["SUBMITTED"], ABSENT: ["ABSENT"] };
  const seats = filter === "ALL" ? v.seats : v.seats.filter((s) => states[filter].includes(s.state));
  const clock = v.clock;
  return (
    <div className="flex flex-col gap-4">
      {/* the room's clock and the main actions */}
      <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-4">
          <Badge tone={v.status === "RUNNING" ? "success" : v.status === "PAUSED" ? "warning" : v.status === "ENDED" ? "neutral" : "info"}>{v.status === "SCHEDULED" ? "Not started" : v.status === "RUNNING" ? "Running" : v.status === "PAUSED" ? "Paused" : "Ended"}</Badge>
          <span className="flex items-center gap-2">
            <Icon name="timer" className="text-icon-2" />
            <span className="font-mono text-h3 text-ink">{clock && clock.status !== "WAITING" ? mmss(clock.remainingSeconds) : `${v.slot.durationMinutes} min`}</span>
            <span className="text-body-sm text-ink-2">{clock?.endsAtLabel ? `left · ends ${clock.endsAtLabel}` : `starts ${v.slot.label.split(" · ").slice(1).join(" · ")}`}</span>
          </span>
          {v.status === "RUNNING" ? <span className="text-body-sm text-ink-2">Late sign-in until {v.lateUntilLabel}</span> : null}
          {clock?.pausedReason ? <span className="text-body-sm text-warning-ink">{clock.pausedReason}</span> : null}
        </div>
        {v.canEdit ? (
          <div className="flex flex-wrap gap-2">
            {v.status === "SCHEDULED" ? (
              <Button leadingIcon="play_arrow" onClick={() => setDialog("start")}>
                Start the exam
              </Button>
            ) : null}
            {v.status === "RUNNING" ? (
              <Button variant="secondary" leadingIcon="pause" onClick={() => setDialog("pause")}>
                Pause room
              </Button>
            ) : null}
            {v.status === "PAUSED" ? (
              <Button leadingIcon="play_arrow" loading={act.busy === "resume"} onClick={() => call("resume", `/cbt/console/sittings/${v.id}/resume`)}>
                Resume room
              </Button>
            ) : null}
            {v.status === "RUNNING" || v.status === "PAUSED" ? (
              <>
                <Button variant="ghost" leadingIcon="more_time" onClick={() => setDialog("extra")}>
                  Extra time
                </Button>
                <Button variant="ghost" leadingIcon="edit_note" onClick={() => setDialog("incident")}>
                  Log incident
                </Button>
                <Button variant="danger" onClick={() => setDialog("end")}>
                  End the exam
                </Button>
              </>
            ) : null}
          </div>
        ) : (
          <span className="text-body-sm text-ink-2">{v.status === "ENDED" ? "This room has ended. The session report is below." : "You are watching this room. Its invigilators and coordinator run it."}</span>
        )}
      </section>
      {msg ? <Banner tone="success" title={msg} /> : null}
      {act.error && !dialog && !seat ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
      {stale ? <Banner tone="offline" title="Not updating">This console lost touch with the server. The candidates&apos; answers are safe on their computers. It retries every 5 seconds.</Banner> : null}

      {/* tiles: tap to filter the seats */}
      <div className="grid grid-cols-3 gap-2 lg:grid-cols-6">
        {(
          [
            ["ALL", "Expected", t.expected, ""],
            ["WRITING", "In progress", t.writing + t.paused + Math.max(0, t.signedIn - t.writing - t.paused - t.offline - t.submitted - t.awaitingSync), "text-success-ink"],
            ["OFFLINE", "Offline", t.offline + t.awaitingSync, t.offline + t.awaitingSync ? "text-warning-ink" : ""],
            ["NOT_STARTED", "Not started", t.notStarted, ""],
            ["SUBMITTED", "Submitted", t.submitted, "text-brand"],
            ["ABSENT", "Absent", t.absent, t.absent ? "text-danger" : ""],
          ] as [Filter, string, number, string][]
        ).map(([k, label, n, tone]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k} className={cn("flex cursor-pointer flex-col items-start gap-1 rounded-lg border bg-surface p-3 text-left", filter === k ? "border-2 border-brand" : "border-line hover:bg-subtle")}>
            <span className="text-body-sm text-ink-2">{label}</span>
            <span className={cn("text-h2", tone || "text-ink")}>{n}</span>
          </button>
        ))}
      </div>
      {v.startWarning && v.status === "SCHEDULED" ? <Banner tone="info" title={v.startWarning} /> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-surface p-4">
          <div className="flex items-center gap-2">
            <h2 className="flex-1 text-h4 text-ink">Seats</h2>
            <span className="text-body-sm text-ink-2">{live ? "Updates every 5 seconds" : "Final"}</span>
          </div>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
            {seats.map((s) => (
              <li key={s.seat}>
                <button type="button" onClick={() => setSeat(s)} className={cn("flex w-full cursor-pointer flex-col gap-1 rounded-md border p-2.5 text-left hover:shadow-pop", s.state === "OFFLINE" || s.state === "AWAITING_SYNC" ? "border-warning bg-warning-subtle" : s.state === "ABSENT" ? "border-danger-line bg-danger-subtle" : "border-line")}>
                  <span className="flex items-center gap-1">
                    <span className="font-mono text-label text-ink">{s.seat}</span>
                    <span className="flex-1" />
                    <Badge tone={SEAT_TONE[s.state] ?? "neutral"}>{SEAT_LABEL[s.state] ?? s.state}</Badge>
                  </span>
                  <span className="truncate text-body-sm text-ink">{s.fullName}</span>
                  <span className="text-caption text-ink-2">
                    {s.state === "SEATED" ? "Not signed in" : `${s.answered}/${s.questions} · ${s.lastSeenLabel ?? "—"}`}
                    {s.extraMinutes ? ` · +${s.extraMinutes} min` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!seats.length ? <p className="text-body text-ink-2">No seat in this group.</p> : null}
          {v.outOfOrder.length ? <p className="text-body-sm text-ink-3">Out of order: {v.outOfOrder.join(", ")}</p> : null}
        </section>
        <aside className="flex flex-col gap-3">
          <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
            <h2 className="text-h4 text-ink">Hall link</h2>
            <p className="text-body-sm text-ink-2">Open this on every computer in {nameOf(v.room)} before the exam (add &amp;seat=A-14 to name the seat). It works only on set-up computers (below); candidates then sign in with their matric number and slip code.</p>
            <code className="rounded-md bg-subtle p-2 font-mono text-body-sm break-all text-ink">{hallUrl}</code>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                leadingIcon="content_copy"
                onClick={() => {
                  void navigator.clipboard?.writeText(hallUrl).then(() => setCopied(true));
                }}
              >
                {copied ? "Copied" : "Copy link"}
              </Button>
              <a href={v.hallLink} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center gap-1 rounded-md px-3 text-label-sm text-brand hover:bg-brand-subtle md:h-8">
                <Icon name="open_in_new" size={16} /> Open
              </a>
            </div>
          </section>
          <HallComputersCard v={v} roomName={nameOf(v.room)} onChanged={(m) => (m ? setMsg(m) : null, void refresh())} />
          <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
            <h2 className="text-h4 text-ink">Incidents ({v.incidents.length})</h2>
            {v.incidents.length ? (
              <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
                {v.incidents.map((i) => (
                  <li key={i.id} className="flex flex-col border-b border-line pb-2 text-body last:border-0">
                    <span className="text-ink">
                      <span className="font-mono text-ink-2">{i.atLabel}</span> {i.label}
                      {i.seat ? ` · ${i.seat}` : ""}
                      {i.candidate ? ` · ${i.candidate}` : ""}
                    </span>
                    {i.note ? <span className="text-body-sm text-ink-2">{i.note}</span> : null}
                    <span className="text-caption text-ink-3">{i.byName}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-sm text-ink-2">Nothing logged. Power cuts, faults, late arrivals and anything unusual go here and into the session report.</p>
            )}
          </section>
          <section className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4 text-body-sm text-ink-2">
            <h2 className="text-h4 text-ink">Invigilators</h2>
            <p>{v.invigilators.length ? v.invigilators.map((i) => i.fullName).join(", ") : "None named. The coordinator adds them on Exam seats."}</p>
          </section>
        </aside>
      </div>

      {report ? <ReportCard id={v.id} r={report} /> : null}

      {/* start (CO-04 confirm when candidates are missing) */}
      <Dialog
        open={dialog === "start"}
        onClose={() => setDialog(null)}
        icon="play_arrow"
        iconClassName="text-brand"
        title={`Start ${v.slot.course.code} in ${nameOf(v.room)}?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Not yet
            </Button>
            <Button loading={act.busy === "start"} onClick={() => call("start", `/cbt/console/sittings/${v.id}/start`, { confirm: true })}>
              Start now
            </Button>
          </>
        }
      >
        {v.startWarning ? `${v.startWarning} ` : ""}Every signed-in candidate&apos;s questions open and the clock starts for the room. {act.error && dialog === "start" ? <span className="block text-danger">{act.error.message}</span> : null}
      </Dialog>
      <ReasonDialog open={dialog === "pause"} title="Pause the whole room?" body="Every clock stops until you resume. Candidates see that the room is paused." label="Why?" placeholder="Power cut" busy={act.busy === "pause"} error={dialog === "pause" ? act.error?.message : undefined} confirm="Pause room" onClose={() => setDialog(null)} onConfirm={(reason) => call("pause", `/cbt/console/sittings/${v.id}/pause`, { reason })} />
      <ExtraTime open={dialog === "extra"} who="every candidate still writing" busy={act.busy === "extra"} error={dialog === "extra" ? act.error?.message : undefined} onClose={() => setDialog(null)} onConfirm={(minutes, reason) => call("extra", `/cbt/console/sittings/${v.id}/extra-time`, { minutes, reason })} />
      <IncidentPanel open={dialog === "incident"} seats={v.seats} busy={act.busy === "incident"} error={dialog === "incident" ? act.error?.message : undefined} onClose={() => setDialog(null)} onSave={(b) => call("incident", `/cbt/console/sittings/${v.id}/incidents`, b)} />
      <ReasonDialog
        open={dialog === "end"}
        title="End the exam for this room?"
        body={`${t.writing + t.offline + t.paused} still writing: their answers are submitted as they are. Offline seats are kept waiting for their last answers (48 hours). Candidates who never signed in are marked absent.`}
        label={clock?.status === "ENDED" ? "Note (optional)" : "Why end before time is up?"}
        placeholder="All candidates finished early"
        busy={act.busy === "end"}
        error={dialog === "end" ? (act.fields.reason ?? act.error?.message) : undefined}
        confirm="End the exam"
        danger
        onClose={() => setDialog(null)}
        onConfirm={async (reason) => {
          const r = await act.run<SessionReport>("end", "POST", `/cbt/console/sittings/${v.id}/end`, { confirm: true, reason });
          if (r.ok) {
            setReport(r.data);
            setDialog(null);
            await refresh();
          }
        }}
      />
      {seat ? <SeatPanel s={seat} v={v} onClose={() => setSeat(null)} onDone={async (m) => (setSeat(null), setMsg(m), await refresh())} /> : null}
    </div>
  );
}

function ReasonDialog({ open, title, body, label, placeholder, busy, error, confirm, danger, onClose, onConfirm }: { open: boolean; title: string; body: string; label: string; placeholder: string; busy: boolean; error?: string; confirm: string; danger?: boolean; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={danger ? "warning" : "pause_circle"}
      iconClassName={danger ? "text-danger" : "text-warning"}
      title={title}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={() => onConfirm(reason)}>
            {confirm}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-left">
        <p>{body}</p>
        <TextField label={label} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={placeholder} error={error} />
      </div>
    </Dialog>
  );
}

function ExtraTime({ open, who, busy, error, onClose, onConfirm }: { open: boolean; who: string; busy: boolean; error?: string; onClose: () => void; onConfirm: (minutes: number, reason: string) => void }) {
  const [minutes, setMinutes] = useState("15");
  const [reason, setReason] = useState("");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon="more_time"
      iconClassName="text-brand"
      title="Add extra time"
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => onConfirm(Number(minutes), reason)}>
            {`Add ${minutes || 0} minutes`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-left">
        <p>{`For ${who}. Their clocks move on at once and they are told on screen.`}</p>
        <SelectField label="Minutes" value={minutes} onChange={(e) => setMinutes(e.target.value)}>
          {[5, 10, 15, 20, 30, 45, 60].map((m) => (
            <option key={m} value={m}>
              {`${m} minutes`}
            </option>
          ))}
        </SelectField>
        <TextField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Power cut 9:47 – 9:56" error={error} />
      </div>
    </Dialog>
  );
}

function IncidentPanel({ open, seats, busy, error, onClose, onSave, seat }: { open: boolean; seats: ConsoleSeat[]; busy: boolean; error?: string; onClose: () => void; onSave: (b: unknown) => void; seat?: ConsoleSeat }) {
  const [kind, setKind] = useState("POWER_CUT");
  const [who, setWho] = useState(seat?.candidateId ?? "");
  const [note, setNote] = useState("");
  const [pause, setPause] = useState(false);
  return (
    <Panel
      open={open}
      onClose={onClose}
      title="Log an incident"
      onSubmit={() => onSave({ kind, candidateId: who || null, seat: seats.find((s) => s.candidateId === who)?.seat ?? null, note, pauseRoom: pause })}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Log incident
          </Button>
        </>
      }
    >
      {error ? <Banner tone="danger" title={error} /> : null}
      <SelectField label="What happened" value={kind} onChange={(e) => setKind(e.target.value)}>
        {INCIDENT_KINDS.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </SelectField>
      <SelectField label="Candidate (optional)" value={who} onChange={(e) => setWho(e.target.value)}>
        <option value="">The whole room</option>
        {seats
          .filter((s) => s.candidateId)
          .map((s) => (
            <option key={s.candidateId!} value={s.candidateId!}>
              {`${s.seat} · ${s.fullName}`}
            </option>
          ))}
      </SelectField>
      <TextArea label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Generator off 9:47; back on 9:55" />
      {kind === "POWER_CUT" ? <Checkbox label="Pause the whole room now" hint="Every clock stops until you resume." checked={pause} onChange={(e) => setPause(e.target.checked)} /> : null}
    </Panel>
  );
}

function SeatPanel({ s, v, onClose, onDone }: { s: ConsoleSeat; v: ConsoleView; onClose: () => void; onDone: (m: string) => void }) {
  const act = useAction();
  const [mode, setMode] = useState<"move" | "extra" | "end" | "absent" | "incident" | null>(null);
  const [to, setTo] = useState(v.freeSeats[0] ?? "");
  const [note, setNote] = useState("");
  const [absence, setAbsence] = useState("NO_SHOW");
  const id = s.candidateId;
  const writing = ["WRITING", "OFFLINE", "PAUSED", "SIGNED_IN"].includes(s.state);
  const post = async (key: string, path: string, body: unknown, fallback: string) => {
    const r = await act.run<{ message?: string }>(key, key === "absent" ? "PUT" : "POST", path, body);
    if (r.ok) onDone(r.data?.message ?? fallback);
  };
  return (
    <Panel
      open
      variant="sheet"
      onClose={onClose}
      title={`${s.seat} · ${s.fullName ?? "Free seat"}`}
      description={s.matricNumber ? `${s.matricNumber} · ${SEAT_LABEL[s.state] ?? s.state} · ${s.answered} of ${s.questions} answered${s.lastSeenLabel ? ` · last heard ${s.lastSeenLabel}` : ""}` : undefined}
    >
      {act.error ? <Banner tone="danger" title={act.fields.minutes ?? act.error.message ?? "That did not work."} /> : null}
      {s.state === "OFFLINE" ? <Banner tone="warning" title="This computer is offline">She can keep writing: answers are saved on the computer and arrive when it reconnects. If the computer is dead, move her to a free seat; she signs in again there and her clock waits for her.</Banner> : null}
      {s.state === "AWAITING_SYNC" ? <Banner tone="warning" title="Answers still to come">The exam is over but this computer has not sent its last answers. Leave it on and connected; they are accepted for 48 hours.</Banner> : null}
      {s.remainingSeconds != null && writing ? <p className="text-body text-ink">{`${mmss(s.remainingSeconds)} left${s.extraMinutes ? ` (includes ${s.extraMinutes} min extra)` : ""}`}</p> : null}
      {v.canEdit && id ? (
        <div className="flex flex-wrap gap-2">
          {writing || s.state === "SEATED" ? (
            <Button size="sm" variant="secondary" leadingIcon="swap_horiz" onClick={() => setMode("move")}>
              Move to another seat
            </Button>
          ) : null}
          {writing ? (
            <>
              <Button size="sm" variant="secondary" leadingIcon="more_time" onClick={() => setMode("extra")}>
                Extra time
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setMode("end")}>
                End her exam
              </Button>
            </>
          ) : null}
          {s.state === "SEATED" ? (
            <Button size="sm" variant="ghost" leadingIcon="person_off" onClick={() => setMode("absent")}>
              Mark absent
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" leadingIcon="edit_note" onClick={() => setMode("incident")}>
            Log incident
          </Button>
        </div>
      ) : null}
      {mode === "move" ? (
        <div className="flex flex-col gap-2 rounded-md border border-line p-3">
          <SelectField label="Free working seat" value={to} onChange={(e) => setTo(e.target.value)}>
            {v.freeSeats.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </SelectField>
          <TextField label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Computer froze" />
          <p className="text-body-sm text-ink-2">Her clock pauses until she signs in at the new seat with her matric number and slip code. The old computer stops.</p>
          <Button loading={act.busy === "move"} disabled={!to} onClick={() => post("move", `/cbt/console/candidates/${id}/move`, { seat: to, note }, `Moved to ${to}`)}>
            {`Move to ${to || "…"}`}
          </Button>
        </div>
      ) : null}
      {mode === "extra" ? <ExtraInline busy={act.busy === "extra"} onConfirm={(minutes, reason) => post("extra", `/cbt/console/candidates/${id}/extra-time`, { minutes, reason }, `${minutes} minutes added`)} /> : null}
      {mode === "end" ? (
        <div className="flex flex-col gap-2 rounded-md border border-line p-3">
          <TextField label="Reason" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Taken ill; asked to stop" />
          <Button variant="danger" loading={act.busy === "end"} onClick={() => post("end", `/cbt/console/candidates/${id}/end`, { reason: note }, "Her exam is submitted as it is")}>
            Submit her exam as it is
          </Button>
        </div>
      ) : null}
      {mode === "absent" ? (
        <div className="flex flex-col gap-2 rounded-md border border-line p-3">
          <SelectField label="Reason" value={absence} onChange={(e) => setAbsence(e.target.value)}>
            <option value="NO_SHOW">Did not come</option>
            <option value="SICK_EVIDENCE_SEEN">Sick (evidence seen)</option>
            <option value="TURNED_AWAY">Turned away</option>
            <option value="OTHER">Other</option>
          </SelectField>
          <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button loading={act.busy === "absent"} onClick={() => post("absent", `/cbt/candidates/${id}/absence`, { reason: absence, note }, `${s.fullName} marked absent`)}>
            Mark absent
          </Button>
        </div>
      ) : null}
      {mode === "incident" ? <IncidentPanel open seats={v.seats} seat={s} busy={act.busy === "incident"} onClose={() => setMode(null)} onSave={(b) => post("incident", `/cbt/console/sittings/${v.id}/incidents`, b, "Incident logged")} /> : null}
    </Panel>
  );
}

function ExtraInline({ busy, onConfirm }: { busy: boolean; onConfirm: (m: number, reason: string) => void }) {
  const [m, setM] = useState("15");
  const [reason, setReason] = useState("");
  return (
    <div className="flex flex-col gap-2 rounded-md border border-line p-3">
      <SelectField label="Minutes" value={m} onChange={(e) => setM(e.target.value)}>
        {[5, 10, 15, 20, 30].map((x) => (
          <option key={x} value={x}>
            {`${x} minutes`}
          </option>
        ))}
      </SelectField>
      <TextField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Computer froze for 12 minutes" />
      <Button loading={busy} onClick={() => onConfirm(Number(m), reason)}>
        {`Add ${m} minutes`}
      </Button>
    </div>
  );
}

function ReportCard({ id, r }: { id: string; r: SessionReport }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex-1 text-h4 text-ink">Session report</h2>
        <a href={`/api/v1/cbt/console/sittings/${id}/report.pdf`} className="inline-flex h-12 items-center gap-1 rounded-md px-3 text-label-sm text-brand hover:bg-brand-subtle md:h-8">
          <Icon name="picture_as_pdf" size={16} /> PDF
        </a>
        <a href={`/api/v1/cbt/console/sittings/${id}/report.csv`} className="inline-flex h-12 items-center gap-1 rounded-md px-3 text-label-sm text-brand hover:bg-brand-subtle md:h-8">
          <Icon name="download" size={16} /> CSV
        </a>
      </div>
      <p className="text-body-lg text-ink">{`${r.sat} of ${r.expected} sat · ${r.submitted} submitted · ${r.absent.length} absent · ${r.answersOnServer.toLocaleString("en-NG")} answers on the server`}</p>
      <Banner tone={r.synced ? "success" : "warning"} title={r.message}>
        {r.awaitingSync.length ? r.awaitingSync.map((a) => `${a.seat} ${a.fullName} (last heard ${a.lastSeenLabel})`).join(" · ") : undefined}
      </Banner>
      {r.removedComputers && r.removedComputers.arrived > 0 ? (
        <Banner tone={r.removedComputers.afterRemoval > 0 ? "warning" : "info"} title="Removed computers">
          {r.removedComputers.message}
        </Banner>
      ) : null}
      {r.absent.length ? <p className="text-body text-ink-2">Absent: {r.absent.map((a) => ("student" in a.candidate ? a.candidate.student.fullName : a.candidate.fullName)).join(", ")}. The exams unit can book them into a make-up.</p> : null}
    </section>
  );
}
