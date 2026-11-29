"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import { LENGTHS, addDays, clock12, lengthLabel, providerOf, shortDay, todayLagos } from "@/lib/b4";
import type { GoogleStatus, LiveCourses, LiveMode, SchedulePreview, Scheduled } from "@/lib/types-b4";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { ClashBox, RadioCards, Switch, type ClashError } from "./bits";
import { connectHref } from "./google-card";

/** LC-02 "Schedule a class" button and its side sheet (LC-02b not connected, LC-02c clash). */
export function ScheduleButton({ courses, google, courseId, label = "Schedule a class" }: { courses: LiveCourses; google: GoogleStatus | null; courseId?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const can = courses.items.some((c) => c.canSchedule);
  if (!can) return null;
  return (
    <>
      <Button leadingIcon="add" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open ? <SchedulePanel courses={courses} google={google} initialCourse={courseId} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function SchedulePanel({ courses, google, initialCourse, onClose }: { courses: LiveCourses; google: GoogleStatus | null; initialCourse?: string; onClose: () => void }) {
  const router = useRouter();
  const act = useAction();
  const options = courses.items.filter((c) => c.canSchedule);
  const sem = courses.semester;
  const connected = google?.status === "CONNECTED";
  const [courseId, setCourseId] = useState(options.find((c) => c.courseId === initialCourse)?.courseId ?? options[0]?.courseId ?? "");
  const [title, setTitle] = useState("");
  const firstDay = sem && sem.startsOn > todayLagos() ? sem.startsOn : addDays(todayLagos(), 1);
  const [date, setDate] = useState(firstDay);
  const [start, setStart] = useState("18:00");
  const [length, setLength] = useState(60);
  const [weekly, setWeekly] = useState(true);
  const [until, setUntil] = useState(sem?.endsOn && sem.endsOn > firstDay ? sem.endsOn : addDays(firstDay, 56));
  const [note, setNote] = useState("");
  // The ODeL admin has no Google card (google is null): a Meet class uses the course lecturer's Google, so Meet is the default there too.
  const [mode, setMode] = useState<LiveMode>(!google || google.defaultMode === "GOOGLE_MEET" || connected ? "GOOGLE_MEET" : "LINK");
  const [url, setUrl] = useState("");
  const [notify, setNotify] = useState(true);
  const [preview, setPreview] = useState<SchedulePreview | null>(null);
  const [clash, setClash] = useState<ClashError | null>(null);
  const seq = useRef(0);
  const course = options.find((c) => c.courseId === courseId);

  const bodyOf = useMemo(
    () => (allowClash: boolean, forPreview = false) => ({
      courseId,
      semesterId: sem?.id ?? null,
      title: title.trim() || (forPreview ? "Live class" : ""),
      date,
      startTime: start,
      durationMinutes: length,
      repeatWeekly: weekly,
      until: weekly ? until : null,
      note: note.trim() || null,
      mode,
      meetingUrl: mode === "LINK" ? url.trim() || (forPreview ? "https://example.com/meeting" : null) : null,
      notifyStudents: notify,
      allowClash,
    }),
    [courseId, sem?.id, title, date, start, length, weekly, until, note, mode, url, notify],
  );

  // The drawer re-checks the dates and clashes as she types (nothing is saved).
  useEffect(() => {
    if (!courseId || !date || !start) return;
    const n = ++seq.current;
    const t = window.setTimeout(async () => {
      const r = await api<SchedulePreview>("POST", "/live/classes/preview", bodyOf(false, true));
      if (n !== seq.current) return;
      setPreview(r.ok ? r.data : null);
    }, 400);
    return () => window.clearTimeout(t);
  }, [bodyOf, courseId, date, start]);

  async function submit(allowClash: boolean) {
    setClash(null);
    const r = await act.run<Scheduled>(allowClash ? "anyway" : "save", "POST", "/live/classes", bodyOf(allowClash));
    if (r.ok) {
      const first = r.data.classes[0];
      router.push(first ? `/staff/live-classes/${first.id}?done=${encodeURIComponent(r.data.message)}` : `/staff/live-classes?done=${encodeURIComponent(r.data.message)}`);
      router.refresh();
      return;
    }
    if (r.error.error === "clash") setClash(r.error as ClashError);
  }

  const err = act.error;
  const needsGoogle = err?.error === "google_not_connected" || err?.error === "google_reconnect";
  const shownClashes = clash?.clashes ?? preview?.clashes ?? [];
  const suggestion = clash ? clash.suggestion : preview?.suggestion;
  const hostLecturer = course?.lecturer?.fullName;
  const pasted = providerOf(url);

  return (
    <Panel
      open
      onClose={onClose}
      variant="sheet"
      title="Schedule a live class"
      busy={act.busy !== null}
      onSubmit={() => void submit(false)}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"} disabled={!courseId}>
            {/* One class needs no count; a weekly label waits for the preview of these same dates. */ weekly ? (preview && preview.count > 1 ? preview.buttonLabel : "Schedule classes") : "Schedule class"}
          </Button>
        </>
      }
    >
      {needsGoogle ? (
        <Banner
          tone="warning"
          title={err?.error === "google_reconnect" ? "Your Google connection has expired" : "Google is not connected"}
          action={
            <span className="flex flex-wrap gap-4">
              <a href={connectHref("/staff/live-classes")} className="underline">
                {err?.error === "google_reconnect" ? "Reconnect Google" : "Connect Google"}
              </a>
              <button type="button" className="underline" onClick={() => { setMode("LINK"); act.reset(); }}>
                Paste a meeting link instead
              </button>
            </span>
          }
        >
          {err?.message}
        </Banner>
      ) : err && err.error !== "clash" && !Object.keys(act.fields).length ? (
        <Banner tone="danger" title={err.message ?? "Not scheduled. Try again."} />
      ) : null}
      <SelectField label="Course" value={courseId} onChange={(e) => setCourseId(e.target.value)} error={act.fields.courseId}>
        {options.map((c) => (
          <option key={c.courseId} value={c.courseId}>
            {c.label}
          </option>
        ))}
      </SelectField>
      <TextField label="Title students will see" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Linked lists Q&A" error={act.fields.title} />
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label="Date" type="date" value={date} min={todayLagos()} max={sem?.endsOn} onChange={(e) => setDate(e.target.value)} error={act.fields.date} />
        <TextField label="Starts" type="time" step={900} value={start} onChange={(e) => setStart(e.target.value)} error={act.fields.startTime} hint="Lagos time" />
        <SelectField label="Length" value={length} onChange={(e) => setLength(Number(e.target.value))} error={act.fields.durationMinutes}>
          {LENGTHS.map((m) => (
            <option key={m} value={m}>
              {lengthLabel(m)}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="grid items-end gap-3 sm:grid-cols-2">
        <Switch label="Repeat every week" checked={weekly} onChange={setWeekly} />
        {weekly ? <TextField label="Until" type="date" value={until} min={date} max={sem?.endsOn} onChange={(e) => setUntil(e.target.value)} error={act.fields.until} hint={preview?.untilLabel ?? undefined} /> : null}
      </div>
      <ClashBox clashes={shownClashes} suggestion={suggestion} onUse={(t) => { setStart(t); setClash(null); }} onAnyway={clash ? () => void submit(true) : undefined} busy={act.busy === "anyway"} />
      <TextArea label="Note to students (optional)" value={note} maxLength={500} rows={3} onChange={(e) => setNote(e.target.value)} placeholder="Watch Lecture 5 first. Bring your questions on insertion and deletion." hint={`${note.length} / 500`} error={act.fields.note} />
      <RadioCards
        legend="Meeting"
        name="mode"
        value={mode}
        onChange={(v) => {
          setMode(v);
          act.reset();
        }}
        options={[
          {
            value: "GOOGLE_MEET",
            label: "Google Meet · we create the link",
            hint: connected
              ? `In ${google?.email ?? "your"} Google Calendar. Students join from the portal without a Google account.`
              : hostLecturer && !google
                ? `Uses ${hostLecturer}'s connected Google account.`
                : "Connect your Google account first, or paste a link.",
          },
          { value: "LINK", label: "Paste a meeting link", hint: "Microsoft Teams, Zoom or any other meeting. Attendance comes from the participant list you upload after class." },
        ]}
      />
      {mode === "GOOGLE_MEET" && google && !connected ? (
        <p className="flex flex-wrap items-center gap-2 rounded-md bg-warning-subtle px-3 py-2 text-body-sm text-warning-ink">
          <Icon name="warning" size={16} />
          {google.status === "NEEDS_RECONNECT" ? "Your Google connection has expired." : "Google is not connected yet."}
          <a href={connectHref("/staff/live-classes")} className="font-semibold underline">
            {google.status === "NEEDS_RECONNECT" ? "Reconnect Google" : "Connect Google"}
          </a>
        </p>
      ) : null}
      {mode === "LINK" ? (
        <TextField
          label="Meeting link"
          type="url"
          inputMode="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://teams.microsoft.com/l/meetup-join/…"
          error={act.fields.meetingUrl}
          hint={pasted ? `${pasted} link · students get it only inside the join window` : "Starts with https://. Students get it only from 10 minutes before the class."}
        />
      ) : null}
      {mode === "GOOGLE_MEET" ? (
        <div className="flex gap-3 rounded-md bg-info-subtle p-3 text-body-sm text-ink-2">
          <Icon name="videocam" className="text-info" />
          <p>
            We create the Google Meet link when you save. Students join from the portal or app without a Google account. {google?.recordingNote ?? "Turn on recording when you start; the recording is posted for you."}
          </p>
        </div>
      ) : null}
      <Switch label="Tell students now by push and email" hint={`${course?.students ?? 0} students · reminders go 1 day and 30 minutes before`} checked={notify} onChange={setNotify} />
      {weekly && preview && preview.count > 1 ? (
        <p className="text-body-sm text-ink-2">
          {preview.count} classes · {clock12(start)} · first {shortDay(preview.dates[0])} · last {shortDay(preview.dates[preview.dates.length - 1])}
        </p>
      ) : null}
    </Panel>
  );
}
