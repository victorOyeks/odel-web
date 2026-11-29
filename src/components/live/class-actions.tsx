"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import { LENGTHS, beforeEnd, clock12, lengthLabel, providerOf, recordingMoving, todayLagos, weekdayOf } from "@/lib/b4";
import type { Changed, LiveClass, Scope } from "@/lib/types-b4";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { ClashBox, RadioCards, Switch, type ClashError } from "./bits";

/** Opens the meeting in a new tab. The tab is opened first (in the click) so pop-up blockers let it through. */
export function StartButton({ c, size = "md", label }: { c: LiveClass; size?: "sm" | "md" | "lg"; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        size={size}
        leadingIcon="videocam"
        loading={busy}
        onClick={async () => {
          setError(null);
          setBusy(true);
          const w = window.open("about:blank", "_blank");
          const r = await api<{ url: string }>("POST", `/live/classes/${c.id}/start`);
          setBusy(false);
          if (r.ok && r.data.url) {
            if (w) w.location.href = r.data.url;
            else window.location.href = r.data.url;
          } else {
            w?.close();
            setError(r.ok ? "The meeting link is missing. Paste a link instead." : (r.error.message ?? "We could not open the meeting. Try again."));
          }
        }}
      >
        {label ?? (c.mode === "GOOGLE_MEET" ? "Start class in Meet" : "Open the meeting")}
      </Button>
      {error ? (
        <span role="alert" className="text-body-sm text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** Refreshes the page while something moves elsewhere (Meet link, attendance, recording) or the class is about to start. */
export function AutoRefresh({ c }: { c: LiveClass }) {
  const router = useRouter();
  const busy = recordingMoving(c.recording?.status) || c.attendance?.status === "COLLECTING" || c.state === "STARTING_SOON" || c.state === "LIVE" || c.state === "UPCOMING";
  useEffect(() => {
    if (!busy) return;
    const soon = Date.parse(c.startsAt) - Date.now();
    // Every 30 s while something is happening; an upcoming class only re-checks when its state could change.
    const every = c.state === "UPCOMING" ? Math.max(30_000, Math.min(soon - 10 * 60_000 + 1000, 10 * 60_000)) : 30_000;
    const t = window.setInterval(() => router.refresh(), every);
    return () => window.clearInterval(t);
  }, [busy, c.startsAt, c.state, router]);
  return null;
}

/** LC-03 header actions: Edit (LC-02d), Move or cancel (LC-04, cancel), Put back on (LC-03d), Start (LC-01c / LC-03e). */
export function ClassActions({ c }: { c: LiveClass }) {
  const [dlg, setDlg] = useState<null | "edit" | "move" | "cancel" | "restore">(null);
  const ended = c.state === "ENDED";
  const cancelled = c.status === "CANCELLED";
  return (
    <div className="flex flex-wrap gap-2">
      {c.canEdit && !ended && !cancelled ? (
        <>
          <Button variant="secondary" leadingIcon="edit" onClick={() => setDlg("edit")}>
            Edit
          </Button>
          <Button variant="secondary" leadingIcon="event" onClick={() => setDlg("move")}>
            Move
          </Button>
          <Button variant="secondary" leadingIcon="block" onClick={() => setDlg("cancel")}>
            Cancel class
          </Button>
        </>
      ) : null}
      {c.canEdit && cancelled && beforeEnd(c.endsAt) ? (
        <Button variant="secondary" leadingIcon="undo" onClick={() => setDlg("restore")}>
          Put the class back on
        </Button>
      ) : null}
      {c.canStart && !cancelled && c.linkStatus === "READY" && (c.state === "STARTING_SOON" || c.state === "LIVE" || c.state === "UPCOMING") ? <StartButton c={c} /> : null}
      {dlg === "edit" ? <EditPanel c={c} onClose={() => setDlg(null)} /> : null}
      {dlg === "move" ? <MovePanel c={c} onClose={() => setDlg(null)} /> : null}
      {dlg === "cancel" ? <CancelPanel c={c} onClose={() => setDlg(null)} /> : null}
      <RestoreDialog c={c} open={dlg === "restore"} onClose={() => setDlg(null)} />
    </div>
  );
}

function scopeOptions(c: LiveClass) {
  const later = c.ofCount - c.number;
  return [
    { value: "THIS" as Scope, label: "This class only", hint: c.whenLabel },
    ...(later > 0 ? [{ value: "THIS_AND_LATER" as Scope, label: `This and the ${later} later class${later === 1 ? "" : "es"} (${later + 1})`, hint: `Class ${c.number} to ${c.ofCount} of the series` }] : []),
  ];
}

function useDone() {
  const router = useRouter();
  return (message: string, goTo?: string) => {
    router.replace(`${goTo ?? window.location.pathname}?done=${encodeURIComponent(message)}`, { scroll: false });
    router.refresh();
  };
}

function EditPanel({ c, onClose }: { c: LiveClass; onClose: () => void }) {
  const act = useAction();
  const done = useDone();
  const [scope, setScope] = useState<Scope>("THIS");
  const [title, setTitle] = useState(c.title);
  const [note, setNote] = useState(c.note ?? "");
  const [notify, setNotify] = useState(false);
  return (
    <Panel
      open
      onClose={onClose}
      variant="sheet"
      title="Edit class"
      description="To change the day or time, use Move: students are told at once and reminders are re-timed."
      busy={act.busy !== null}
      onSubmit={async () => {
        const r = await act.run<LiveClass>("save", "PATCH", `/live/classes/${c.id}`, { scope, title: title.trim(), note: note.trim() || null, notifyStudents: notify });
        if (r.ok) {
          onClose();
          done(r.data.message ?? "Saved");
        }
      }}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            Save
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
      {c.ofCount > 1 ? <RadioCards legend="Change" name="scope" value={scope} onChange={setScope} options={scopeOptions(c)} /> : null}
      <TextField label="Title students will see" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} error={act.fields.title} />
      <TextArea label="Note to students (optional)" value={note} maxLength={500} rows={4} onChange={(e) => setNote(e.target.value)} hint={`${note.length} / 500`} error={act.fields.note} />
      <Switch label="Tell students about the change" hint="By the bell and push. Leave it off for a small fix." checked={notify} onChange={setNotify} />
    </Panel>
  );
}

const WEEKDAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/** LC-04 / LC-04b / LC-04c: move this class (a date) or this and later ones (a day of the week); LC-04d clash. */
function MovePanel({ c, onClose }: { c: LiveClass; onClose: () => void }) {
  const act = useAction();
  const done = useDone();
  const [scope, setScope] = useState<Scope>("THIS");
  const [date, setDate] = useState(c.date < todayLagos() ? todayLagos() : c.date);
  const [weekday, setWeekday] = useState(weekdayOf(c.date).toUpperCase());
  const [start, setStart] = useState(c.startTime);
  const [length, setLength] = useState(c.durationMinutes);
  const [message, setMessage] = useState("");
  const [clash, setClash] = useState<ClashError | null>(null);
  const n = scope === "THIS" ? 1 : c.ofCount - c.number + 1;
  async function submit(allowClash: boolean) {
    setClash(null);
    const r = await act.run<Changed>(allowClash ? "anyway" : "move", "POST", `/live/classes/${c.id}/move`, {
      scope,
      date: scope === "THIS" ? date : null,
      weekday: scope === "THIS_AND_LATER" ? weekday : null,
      startTime: start,
      durationMinutes: length,
      message: message.trim() || null,
      allowClash,
    });
    if (r.ok) {
      onClose();
      const same = r.data.classes.find((x) => x.id === c.id) ?? r.data.classes[0];
      done(r.data.message, same ? `/staff/live-classes/${same.id}` : undefined);
    } else if (r.error.error === "clash") setClash(r.error as ClashError);
  }
  return (
    <Panel
      open
      onClose={onClose}
      variant="sheet"
      title="Move class"
      description={`${c.course.code} · ${c.title} · now ${c.whenLabel}`}
      busy={act.busy !== null}
      onSubmit={() => void submit(false)}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "move"}>
            {n === 1 ? "Move and tell students" : `Move ${n} classes and tell students`}
          </Button>
        </>
      }
    >
      {act.error && act.error.error !== "clash" && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not moved."} /> : null}
      {c.ofCount > 1 ? <RadioCards legend="Which classes" name="scope" value={scope} onChange={setScope} options={scopeOptions(c)} /> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        {scope === "THIS" ? (
          <TextField label="New date" type="date" value={date} min={todayLagos()} onChange={(e) => setDate(e.target.value)} error={act.fields.date} />
        ) : (
          <SelectField label="Day of the week" value={weekday} onChange={(e) => setWeekday(e.target.value)} error={act.fields.weekday}>
            {WEEKDAYS.map((d) => (
              <option key={d} value={d}>
                {cap(d)}
              </option>
            ))}
          </SelectField>
        )}
        <TextField label="Starts" type="time" step={900} value={start} onChange={(e) => setStart(e.target.value)} hint="Lagos time" error={act.fields.startTime} />
        <SelectField label="Length" value={length} onChange={(e) => setLength(Number(e.target.value))}>
          {[...new Set([...LENGTHS, c.durationMinutes])].sort((a, b) => a - b).map((m) => (
            <option key={m} value={m}>
              {lengthLabel(m)}
            </option>
          ))}
        </SelectField>
      </div>
      <ClashBox clashes={clash?.clashes ?? []} suggestion={clash?.suggestion} onUse={(t) => { setStart(t); setClash(null); }} onAnyway={() => void submit(true)} anywayLabel="Move anyway" busy={act.busy === "anyway"} />
      <TextArea
        label="Message to students"
        value={message}
        maxLength={500}
        rows={4}
        onChange={(e) => setMessage(e.target.value)}
        placeholder={`The faculty board meets on ${weekdayOf(c.date)} afternoon, so this week's class moves. Same meeting link.`}
        hint="Sent at once by push, bell and email with the new time. Reminders are re-timed."
        error={act.fields.message}
      />
      <p className="text-body-sm text-ink-2">
        {c.mode === "GOOGLE_MEET" ? "The Google Calendar event moves too; the Meet link stays the same." : "The meeting link stays the same. Change the time in Teams or Zoom as well."} New time: {clock12(start)}.
      </p>
    </Panel>
  );
}

function CancelPanel({ c, onClose }: { c: LiveClass; onClose: () => void }) {
  const act = useAction();
  const done = useDone();
  const [scope, setScope] = useState<Scope>("THIS");
  const [message, setMessage] = useState("");
  const n = scope === "THIS" ? 1 : c.ofCount - c.number + 1;
  return (
    <Panel
      open
      onClose={onClose}
      title={n === 1 ? "Cancel this class?" : `Cancel ${n} classes?`}
      description={`${c.course.code} · ${c.title} · ${c.whenLabel}`}
      busy={act.busy !== null}
      onSubmit={async () => {
        const r = await act.run<Changed>("cancel", "POST", `/live/classes/${c.id}/cancel`, { scope, message: message.trim() });
        if (r.ok) {
          onClose();
          done(r.data.message);
        }
      }}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Keep the class
          </Button>
          <Button type="submit" variant="danger" loading={act.busy === "cancel"} disabled={!message.trim()}>
            {n === 1 ? "Cancel class and tell students" : `Cancel ${n} classes and tell students`}
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not cancelled."} /> : null}
      {c.ofCount > 1 ? <RadioCards legend="Which classes" name="scope" value={scope} onChange={setScope} options={scopeOptions(c)} /> : null}
      <TextArea label="Message to students" value={message} maxLength={500} rows={4} onChange={(e) => setMessage(e.target.value)} placeholder="I am at an external examiners' meeting. Watch the Week 5 recording instead; we will cover your questions next week." hint="Required. Sent at once by push, bell and email; reminders stop, even if one was already sent." error={act.fields.message} />
    </Panel>
  );
}

function RestoreDialog({ c, open, onClose }: { c: LiveClass; open: boolean; onClose: () => void }) {
  const act = useAction();
  const done = useDone();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon="undo"
      iconClassName="text-brand"
      title="Put the class back on?"
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Not now
          </Button>
          <Button
            loading={act.busy === "restore"}
            onClick={async () => {
              const r = await act.run<LiveClass>("restore", "POST", `/live/classes/${c.id}/restore`);
              if (r.ok) {
                onClose();
                done(r.data.message ?? "The class is back on · students told");
              }
            }}
          >
            Put back on and tell students
          </Button>
        </>
      }
    >
      {c.whenLabel}. Students are told it is back on and the reminders start again.
      {act.error ? <span className="mt-2 block text-danger">{act.error.message}</span> : null}
    </Dialog>
  );
}

/** LC-03b: Google did not create the Meet link: try again, or paste a link instead. */
export function LinkFailed({ c }: { c: LiveClass }) {
  const act = useAction();
  const done = useDone();
  const [paste, setPaste] = useState(false);
  const [url, setUrl] = useState("");
  const p = providerOf(url);
  return (
    <Banner tone="danger" title="Google did not create the Meet link" action={null}>
      <div className="flex flex-col gap-3">
        <p>{c.linkError ?? "The classes are saved, but students are not told until there is a link. Try again, or paste a meeting link."}</p>
        {act.error && !Object.keys(act.fields).length ? <p className="text-danger">{act.error.message}</p> : null}
        {c.canEdit ? (
          paste ? (
            <form
              noValidate
              className="flex flex-col gap-2 sm:flex-row sm:items-start"
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await act.run<LiveClass>("paste", "PUT", `/live/classes/${c.id}/link`, { meetingUrl: url.trim() });
                if (r.ok) done(r.data.message ?? "Link saved · students told");
              }}
            >
              <TextField label="Meeting link" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://zoom.us/j/…" error={act.fields.meetingUrl} hint={p ? `${p} link for every class of the series` : "Used for every class of the series."} className="flex-1" />
              <Button type="submit" loading={act.busy === "paste"} className="sm:mt-7">
                Save link
              </Button>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                leadingIcon="refresh"
                loading={act.busy === "retry"}
                onClick={async () => {
                  const r = await act.run<LiveClass>("retry", "POST", `/live/classes/${c.id}/link/retry`);
                  if (r.ok) done(r.data.message ?? (r.data.linkStatus === "READY" ? "Meet link created · students told" : "Google failed again. Paste a link instead."));
                }}
              >
                Try again
              </Button>
              <Button size="sm" variant="secondary" leadingIcon="link" onClick={() => setPaste(true)}>
                Paste a link instead
              </Button>
            </div>
          )
        ) : null}
      </div>
    </Banner>
  );
}
