"use client";

// XO-08 schedule a sitting with the live plan (XO-08b clash → special slot, XO-08c more students than computers → second
// slot), B24 move or cancel, publish; XO-09c absentees and make-up sittings.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import { plusDays } from "@/lib/b5";
import type { Absentee, CbtCentre, CbtExam, Plan, Slot } from "@/lib/types-b5";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/text-field";

export function ScheduleButton({ exams, centres, examId }: { exams: CbtExam[]; centres: CbtCentre[]; examId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button leadingIcon="add" onClick={() => setOpen(true)} disabled={!exams.length}>
        Schedule a sitting
      </Button>
      {open ? <ScheduleSheet exams={exams} centres={centres} examId={examId} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ScheduleSheet({ exams, centres, examId, onClose }: { exams: CbtExam[]; centres: CbtCentre[]; examId?: string; onClose: () => void }) {
  const router = useRouter();
  const act = useAction();
  const [v, setV] = useState({ examId: examId ?? exams[0]?.id ?? "", date: plusDays(7), startTime: "09:00" });
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [checking, setChecking] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [overflow, setOverflow] = useState<{ date: string; startTime: string } | null>(null);
  const [clashSlot, setClashSlot] = useState<{ date: string; startTime: string } | null>(null);
  const exam = exams.find((e) => e.id === v.examId);
  const eligibleCentres = centres.filter((c) => exam?.mode === "PAPER" || c.runsCbt);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      if (!v.examId || !v.date || !v.startTime) return;
      setChecking(true);
      const r = await api<Plan>("POST", "/cbt/slots/check", { ...v, centreIds: chosen, centreMoves: [], kind: "REGULAR" });
      if (!alive) return;
      setChecking(false);
      if (r.ok) {
        setPlan(r.data);
        setPlanError(null);
        const sug = r.data.centres.find((c) => c.suggestion)?.suggestion;
        setOverflow(sug ? { date: sug.date, startTime: sug.startTime } : null);
        setClashSlot(r.data.clashCount ? { date: v.date, startTime: addHours(v.startTime, 3) } : null);
      } else {
        setPlan(null);
        setPlanError(r.error.fields ? Object.values(r.error.fields)[0] : (r.error.message ?? "We could not check that time."));
      }
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [v, chosen]);

  async function save() {
    const short = plan?.centres.some((c) => c.shortBy > 0);
    const r = await act.run<{ slot: Slot; message: string }>("save", "POST", "/cbt/slots", { ...v, centreIds: chosen, centreMoves: [], kind: "REGULAR", overflow: short ? overflow : null, clashSlot: plan?.clashCount ? clashSlot : null });
    if (r.ok) router.push(`/staff/exam-timetable/${r.data.slot.id}?done=${encodeURIComponent(r.data.message)}`);
  }
  const short = plan?.centres.filter((c) => c.shortBy > 0) ?? [];
  return (
    <Panel
      open
      variant="sheet"
      onClose={onClose}
      title="Schedule a sitting"
      description="Every registered student of the course is booked at their study centre. Check the plan before saving."
      onSubmit={save}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"} disabled={!plan || checking}>
            Save sitting
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "That did not save."} /> : null}
      <SelectField label="Exam" value={v.examId} onChange={(e) => setV({ ...v, examId: e.target.value })} error={act.fields.examId}>
        {exams.map((e) => (
          <option key={e.id} value={e.id}>
            {`${e.course.code} · ${e.mode === "CBT" ? "CBT" : "Paper"} · ${e.durationMinutes} min${e.slots.length ? ` · ${e.slots.length} sitting${e.slots.length === 1 ? "" : "s"} already` : ""}`}
          </option>
        ))}
      </SelectField>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Date" type="date" value={v.date} min={plusDays(0)} onChange={(e) => setV({ ...v, date: e.target.value })} error={act.fields.date} />
        <TextField label="Starts (Lagos time)" type="time" step={300} value={v.startTime} onChange={(e) => setV({ ...v, startTime: e.target.value })} error={act.fields.startTime} />
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-label text-ink">Centres</legend>
        <Checkbox label="Every centre with students of this course" hint={exam?.mode === "CBT" ? "Only centres that run CBT take computer-based sittings." : undefined} checked={chosen === null} onChange={(e) => setChosen(e.target.checked ? null : eligibleCentres.map((c) => c.id))} />
        {chosen !== null
          ? eligibleCentres.map((c) => (
              <Checkbox key={c.id} className="ml-6" label={c.name} hint={`${c.workingSeats} working ${exam?.mode === "PAPER" ? "seats" : "computers"}`} checked={chosen.includes(c.id)} onChange={(e) => setChosen((xs) => (e.target.checked ? [...(xs ?? []), c.id] : (xs ?? []).filter((x) => x !== c.id)))} />
            ))
          : null}
      </fieldset>
      <section aria-live="polite" className="flex flex-col gap-3 rounded-lg border border-line p-4">
        <div className="flex items-center gap-2">
          <h3 className="flex-1 text-h4 text-ink">The plan</h3>
          {checking ? <Icon name="progress_activity" className="spin text-icon-2" /> : null}
        </div>
        {planError ? <p className="text-body text-danger">{planError}</p> : null}
        {plan ? (
          <>
            <p className="text-body text-ink">
              {plan.label} · {plan.candidates.toLocaleString("en-NG")} candidates · {plan.eligible.toLocaleString("en-NG")} eligible
              {plan.notPaid ? ` · ${plan.notPaid} fee not paid (told to pay; no seat until they do)` : ""}
            </p>
            <ul className="flex flex-col gap-2">
              {plan.centres.map((c) => (
                <li key={c.centre.id} className="flex flex-col gap-0.5 rounded-md bg-subtle p-3">
                  <span className="flex items-center gap-2 text-label text-ink">
                    {c.centre.name}
                    <span className="flex-1" />
                    {c.shortBy ? <Badge tone="danger">{`${c.shortBy} short`}</Badge> : <Badge tone="success">Fits</Badge>}
                  </span>
                  <span className="text-body-sm text-ink-2">
                    {c.candidates} candidates · {c.workingSeats} working {exam?.mode === "PAPER" ? "seats" : "computers"}
                    {c.rooms.some((r) => r.busyWith) ? ` · busy: ${c.rooms.filter((r) => r.busyWith).map((r) => `${r.name} (${r.busyWith})`).join(", ")}` : ""}
                  </span>
                </li>
              ))}
            </ul>
            {plan.withoutCbtCentre.map((w) => (
              <Banner key={w.centre.id} tone="warning" title={w.message} />
            ))}
            {short.length ? (
              <div className="flex flex-col gap-2 rounded-md bg-warning-subtle p-3">
                <p className="text-body text-ink">
                  <strong>More students than computers.</strong> {short.map((c) => `${c.shortBy} at ${c.centre.name}`).join(", ")}. The last candidates by matric number go to a second (special) sitting:
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <TextField label="Second sitting date" type="date" value={overflow?.date ?? v.date} onChange={(e) => setOverflow({ date: e.target.value, startTime: overflow?.startTime ?? v.startTime })} />
                  <TextField label="Starts" type="time" step={300} value={overflow?.startTime ?? ""} onChange={(e) => setOverflow({ date: overflow?.date ?? v.date, startTime: e.target.value })} hint={short[0].suggestion ? `Suggested: ${short[0].suggestion.label}` : undefined} />
                </div>
              </div>
            ) : null}
            {plan.clashCount ? (
              <div className="flex flex-col gap-2 rounded-md bg-warning-subtle p-3">
                <p className="text-body text-ink">
                  <strong>{plan.clashCount} students have another exam at this time</strong> (carry-overs):{" "}
                  {plan.clashes
                    .slice(0, 4)
                    .map((c) => `${c.student.fullName} (${c.with.course})`)
                    .join(", ")}
                  {plan.clashCount > 4 ? " and more" : ""}. They sit at a special time instead:
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <TextField label="Special sitting date" type="date" value={clashSlot?.date ?? v.date} onChange={(e) => setClashSlot({ date: e.target.value, startTime: clashSlot?.startTime ?? v.startTime })} />
                  <TextField label="Starts" type="time" step={300} value={clashSlot?.startTime ?? ""} onChange={(e) => setClashSlot({ date: clashSlot?.date ?? v.date, startTime: e.target.value })} />
                </div>
              </div>
            ) : null}
            {plan.ok ? (
              <p className="flex items-center gap-1 text-body text-success-ink">
                <Icon name="check_circle" size={16} /> Every candidate has a computer and no one has two exams at once.
              </p>
            ) : null}
          </>
        ) : null}
      </section>
      <p className="text-body-sm text-ink-2">Saving creates the sitting as a draft. Publish it to tell students (seats follow) and ask each centre&apos;s coordinator to give seats.</p>
    </Panel>
  );
}
const addHours = (hm: string, h: number) => `${String(Math.min(23, Number(hm.slice(0, 2)) + h)).padStart(2, "0")}:${hm.slice(3, 5)}`;

export function SlotActions({ slot }: { slot: Slot }) {
  const router = useRouter();
  const act = useAction();
  const [panel, setPanel] = useState<"move" | "cancel" | null>(null);
  const [v, setV] = useState({ date: slot.date, startTime: slot.startTime, message: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const started = slot.centres?.some((c) => c.sittings.some((s) => s.status !== "SCHEDULED"));
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {slot.status === "DRAFT" ? (
          <Button
            leadingIcon="send"
            loading={act.busy === "publish"}
            onClick={async () => {
              const r = await act.run<Slot>("publish", "POST", `/cbt/slots/${slot.id}/publish`);
              if (r.ok) {
                setMsg(r.data.message ?? "Published");
                router.refresh();
              }
            }}
          >
            Publish and tell students
          </Button>
        ) : null}
        {slot.status !== "CANCELLED" && !started ? (
          <>
            <Button variant="secondary" leadingIcon="event" onClick={() => setPanel("move")}>
              Move
            </Button>
            <Button variant="ghost" leadingIcon="close" onClick={() => setPanel("cancel")}>
              Cancel sitting
            </Button>
          </>
        ) : null}
      </div>
      {msg ? <Banner tone="success" title={msg} /> : null}
      {act.error && !panel ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
      <Panel
        open={panel === "move"}
        onClose={() => setPanel(null)}
        title="Move this sitting"
        description={slot.status === "PUBLISHED" ? "Every booked student is told by push, bell and email." : undefined}
        onSubmit={async () => {
          const r = await act.run<Slot>("move", "PATCH", `/cbt/slots/${slot.id}`, v);
          if (r.ok) {
            setPanel(null);
            setMsg(r.data.message ?? "Moved");
            router.refresh();
          }
        }}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setPanel(null)}>
              Keep the time
            </Button>
            <Button type="submit" loading={act.busy === "move"}>
              Move and tell students
            </Button>
          </>
        }
      >
        {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="New date" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} error={act.fields.date} />
          <TextField label="Starts" type="time" step={300} value={v.startTime} onChange={(e) => setV({ ...v, startTime: e.target.value })} />
        </div>
        <TextArea label="Message to students (optional)" value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })} />
      </Panel>
      <Dialog
        open={panel === "cancel"}
        onClose={() => setPanel(null)}
        icon="warning"
        iconClassName="text-danger"
        title="Cancel this sitting?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setPanel(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={act.busy === "cancel"}
              onClick={async () => {
                const r = await act.run("cancel", "DELETE", `/cbt/slots/${slot.id}`, { message: v.message || null });
                if (r.ok) router.push("/staff/exam-timetable?done=Sitting%20cancelled");
              }}
            >
              Cancel sitting
            </Button>
          </>
        }
      >
        {slot.status === "PUBLISHED" ? `${slot.candidates} students are told it is cancelled.` : "It is a draft: nobody has been told yet."}
      </Dialog>
    </>
  );
}

/** XO-09c absentees: pick who to book again, then a make-up sitting (seated, confirmed and slipped like any sitting). */
export function Absentees({ items, exams }: { items: Absentee[]; exams: CbtExam[] }) {
  const router = useRouter();
  const act = useAction();
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ date: plusDays(14), startTime: "09:00" });
  const [msg, setMsg] = useState<string | null>(null);
  const pickedRows = items.filter((a) => picked.includes(a.candidate.id));
  const examId = pickedRows[0]?.slot.exam.id;
  const mixed = new Set(pickedRows.map((a) => a.slot.exam.id)).size > 1;
  return (
    <>
      {msg ? <Banner tone="success" title={msg} /> : null}
      <section className="flex flex-col rounded-lg border border-line bg-surface">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <h2 className="flex-1 text-h4 text-ink">Absent candidates ({items.length})</h2>
          <Button size="sm" disabled={!picked.length || mixed} onClick={() => setOpen(true)} leadingIcon="event">
            {picked.length ? `Book a make-up for ${picked.length}` : "Book a make-up"}
          </Button>
        </div>
        {mixed ? <p className="px-4 pt-2 text-body-sm text-warning-ink">Pick candidates of one exam at a time.</p> : null}
        <ul>
          {items.map((a) => (
            <li key={a.candidate.id} className="flex flex-col gap-1 border-b border-line px-4 py-3 last:border-0 md:flex-row md:items-center md:gap-3">
              <Checkbox
                label={
                  <span className="flex flex-col">
                    <span className="font-semibold">{a.candidate.student.fullName}</span>
                    <span className="font-mono text-body-sm text-ink-2">{a.candidate.student.matricNumber}</span>
                  </span>
                }
                checked={picked.includes(a.candidate.id)}
                disabled={!!a.makeup}
                onChange={(e) => setPicked((xs) => (e.target.checked ? [...xs, a.candidate.id] : xs.filter((x) => x !== a.candidate.id)))}
                className="md:w-72"
              />
              <span className="flex-1 text-body text-ink-2">
                <span className="font-mono">{a.slot.course.code}</span> · {a.slot.label} · {a.candidate.centre.name}
              </span>
              <span className="text-body-sm text-ink-2">{a.reason ? a.reason.replace(/_/g, " ").toLowerCase() : "no show"}</span>
              {a.makeup ? <Badge tone="info">{`Make-up ${a.makeup.label}`}</Badge> : <Badge tone="danger">Missed</Badge>}
            </li>
          ))}
        </ul>
      </section>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title="Book a make-up sitting"
        description={`${picked.length} candidate${picked.length === 1 ? "" : "s"} · ${exams.find((e) => e.id === examId)?.course.code ?? ""}. Each gets a fresh paper and a new slip once seats are confirmed.`}
        onSubmit={async () => {
          const r = await act.run<{ slot: Slot; message: string }>("save", "POST", "/cbt/slots", { examId, ...v, centreIds: null, kind: "MAKEUP", candidateIds: picked });
          if (r.ok) {
            setOpen(false);
            setPicked([]);
            setMsg(`${r.data.message}. Publish it from the timetable to tell them.`);
            router.refresh();
          }
        }}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "save"}>
              Book make-up
            </Button>
          </>
        }
      >
        {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not save."} /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Date" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} error={act.fields.date} />
          <TextField label="Starts" type="time" step={300} value={v.startTime} onChange={(e) => setV({ ...v, startTime: e.target.value })} />
        </div>
      </Panel>
    </>
  );
}

export function ConsoleLink({ id, label }: { id: string; label: string }) {
  return (
    <Link href={`/staff/exam-day/${id}`} className="inline-flex min-h-12 items-center gap-1 text-label text-brand hover:underline md:min-h-0">
      <Icon name="monitor_heart" size={16} /> {label}
    </Link>
  );
}
