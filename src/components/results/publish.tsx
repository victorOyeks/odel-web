"use client";

// RS-15 publish now or later (released vs held), RS-15e confirm, RS-15c / RS-15d scheduled with cancel; RS-15b holds with release,
// RS-15g / RS-15h hold a student's results (a conduct case or the university's request; never for fees).
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import type { Hold, Publication, PublishView, StudentHit } from "@/lib/types-b6";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

const lagosToday = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const tomorrow = () => new Date(Date.now() + 3600_000 + 86400_000).toISOString().slice(0, 10);

export function PublishBox({ v, semesterId }: { v: PublishView; semesterId: string }) {
  const router = useRouter();
  const act = useAction();
  const [when, setWhen] = useState<"NOW" | "LATER">("NOW");
  const [day, setDay] = useState(tomorrow());
  const [hm, setHm] = useState("08:00");
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const atIso = () => new Date(`${day}T${hm}:00+01:00`).toISOString();
  const atLabel = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(atIso())).replace(",", "").replace(" am", " am").replace(" pm", " pm");

  if (v.scheduled)
    return (
      <Banner tone="info" icon="schedule" title={`Results will be published on ${v.scheduled.label}`} action={<CancelSchedule id={v.scheduled.id} onCancelled={() => setDone("Schedule cancelled. Nothing is published until you publish now or set a new time.")} />}>
        {`${v.sheets.approved} approved course sheets · ${v.students.release.toLocaleString("en-NG")} students are told then; ${v.students.held} held students are not. Sheets approved before then are included.`}
      </Banner>
    );
  return (
    <section aria-labelledby="pub-h" className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
      <h2 id="pub-h" className="text-h4 text-ink">Publish</h2>
      {done ? <Banner tone="success" title={done} /> : null}
      {!v.canPublish ? (
        <p className="text-body text-ink-2">{v.sheets.approved ? "Only the ODeL director publishes results." : "Nothing to publish yet: no course sheets are approved by Senate."}</p>
      ) : (
        <>
          <fieldset className="flex flex-col gap-1">
            <legend className="text-label text-ink">When</legend>
            {(
              [
                ["NOW", "Now"],
                ["LATER", "At a set date and time"],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3 md:min-h-9">
                <input type="radio" name="when" className="size-5 accent-[var(--brand)]" checked={when === k} onChange={() => setWhen(k)} />
                <span className="text-body-lg text-ink">{l}</span>
              </label>
            ))}
          </fieldset>
          {when === "LATER" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="Date" type="date" value={day} min={lagosToday()} onChange={(e) => setDay(e.target.value)} error={act.fields.at} />
              <TextField label="Time (Lagos)" type="time" value={hm} onChange={(e) => setHm(e.target.value)} hint="Within the next 60 days" />
            </div>
          ) : null}
          <p className="text-body text-ink-2">All approved course sheets of the semester are published together. Sheets still in approval wait for a later publication.</p>
          <div>
            <Button leadingIcon={when === "NOW" ? "campaign" : "schedule"} onClick={() => { setSure(false); act.reset(); setOpen(true); }}>
              {when === "NOW" ? `Publish to ${v.students.release.toLocaleString("en-NG")} students` : `Schedule for ${atLabel()}`}
            </Button>
          </div>
        </>
      )}
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        width="sm"
        title={when === "NOW" ? "Publish now?" : `Publish on ${atLabel()}?`}
        description={`${v.students.release.toLocaleString("en-NG")} students are told by email, push and in the app. ${v.students.held ? `The ${v.students.held} held students see that their results are held and why.` : ""}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!sure}
              loading={act.busy === "p"}
              onClick={async () => {
                const r = await act.run<Publication>("p", "POST", "/results/publish", { semesterId, when, ...(when === "LATER" ? { at: atIso() } : {}), confirm: true });
                if (r.ok) {
                  setOpen(false);
                  // A schedule is shown by its own banner (with Cancel schedule); a success note here would outlive a cancel.
                  setDone(when === "NOW" ? r.data.message ?? "Done" : null);
                  setWhen("NOW");
                  router.refresh();
                }
              }}
            >
              {when === "NOW" ? "Publish now" : "Schedule"}
            </Button>
          </>
        }
      >
        <p className="text-body text-ink-2">{when === "NOW" ? "This cannot be undone. Corrections after publishing go through a change request. A portal sync starts for the released students." : "You can cancel the schedule until then. Once published it cannot be undone; corrections go through a change request."}</p>
        <Checkbox label={v.students.held ? `I have checked the ${v.students.held} held students` : "I have checked the counts"} checked={sure} onChange={(e) => setSure(e.target.checked)} />
        {act.error ? <Banner tone="danger" title={act.fields.at ?? act.error.message ?? "That did not work. Try again."} /> : null}
      </Panel>
    </section>
  );
}

function CancelSchedule({ id, onCancelled }: { id: string; onCancelled: () => void }) {
  const router = useRouter();
  const act = useAction();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="secondary"
        loading={act.busy === "c"}
        onClick={async () => {
          const r = await act.run("c", "DELETE", `/results/publish/${id}`);
          if (r.ok) {
            onCancelled();
            router.refresh();
          }
        }}
      >
        Cancel schedule
      </Button>
      {act.error ? <span className="text-danger">{act.error.message}</span> : null}
    </span>
  );
}

export function ReleaseHold({ h }: { h: Hold }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Release
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        width="sm"
        title={`Release ${h.student.fullName}'s results?`}
        description={h.reason === "CONDUCT" ? "Only once the conduct case is decided. If results are already published she sees them now and is emailed." : "Once the university has cleared her. If results are already published she sees them now and is emailed."}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={act.busy === "r"}
              onClick={async () => {
                const r = await act.run("r", "POST", `/results/holds/${h.id}/release`);
                if (r.ok) {
                  setOpen(false);
                  router.refresh();
                }
              }}
            >
              Release
            </Button>
          </>
        }
      >
        {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      </Panel>
    </>
  );
}

/** RS-15g / RS-15h: find the student (live search), choose why, add a note. */
export function HoldStudent({ semesterId }: { semesterId: string }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<StudentHit[]>([]);
  const [searchMsg, setSearchMsg] = useState<string | null>(null);
  const [who, setWho] = useState<StudentHit | null>(null);
  const [reason, setReason] = useState<"UNIVERSITY" | "CONDUCT">("UNIVERSITY");
  const [note, setNote] = useState("");
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (q.trim().length < 2 || who) return;
    const t = setTimeout(async () => {
      // The people who place holds search here (results-service, read only); they need no access to Students.
      const r = await api<{ items: StudentHit[] }>("GET", `/results/holds/students?${new URLSearchParams({ q: q.trim(), size: "8", ...(semesterId ? { semesterId } : {}) })}`);
      if (r.ok) {
        setFound(r.data.items);
        setSearchMsg(r.data.items.length ? null : "No student matches. Check the name or matric number.");
      } else setSearchMsg(r.error.message ?? "We could not search. Try again.");
    }, 300);
    return () => clearTimeout(t);
  }, [q, who, semesterId]);
  return (
    <>
      <Button size="sm" variant="secondary" leadingIcon="lock" onClick={() => { act.reset(); setOpen(true); }}>
        Hold a student&apos;s results…
      </Button>
      {done ? <Banner tone="success" title={done} /> : null}
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        variant="sheet"
        title="Hold a student's results"
        description="Results are held only for an exam conduct case not yet decided, or at the university's request. Never for fees."
        onSubmit={async () => {
          if (!who) {
            act.setFields({ studentId: "Find the student first: type a name or matric number." });
            return;
          }
          const r = await act.run<Hold>("h", "POST", "/results/holds", { studentId: who.id, semesterId, reason, note: note.trim() });
          if (r.ok) {
            setOpen(false);
            setDone(`Held · ${r.data.student.fullName} is told her results are held and why`);
            setWho(null);
            setQ("");
            setNote("");
            router.refresh();
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "h"} leadingIcon="lock">
              Hold results
            </Button>
          </>
        }
      >
        {who ? (
          <div className="flex items-center gap-3 rounded-md bg-subtle p-3">
            <Icon name="person" className="text-brand" />
            <span className="flex-1 text-body text-ink">
              {who.fullName} <span className="font-mono text-ink-2">{who.matricNumber}</span>
            </span>
            <Button type="button" size="sm" variant="ghost" onClick={() => setWho(null)}>
              Change
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <TextField label="Student" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or matric number" error={act.fields.studentId} autoComplete="off" />
            {searchMsg ? <p className="text-body-sm text-ink-2">{searchMsg}</p> : null}
            {found.length && q.trim().length >= 2 ? (
              <ul className="flex flex-col divide-y divide-line rounded-md border border-line">
                {found.map((f) => (
                  <li key={f.id}>
                    <button type="button" disabled={f.held} className="flex min-h-12 w-full items-center gap-2 px-3 text-left hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60" onClick={() => setWho(f)}>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-body text-ink">{f.fullName}</span>
                        {f.centre ? <span className="text-body-sm text-ink-2">{f.centre}</span> : null}
                      </span>
                      {f.held ? <Badge tone="neutral">Already held</Badge> : null}
                      <span className="font-mono text-body-sm text-ink-2">{f.matricNumber}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
        <fieldset className="flex flex-col gap-1">
          <legend className="text-label text-ink">Why is it held?</legend>
          {(
            [
              ["UNIVERSITY", "Held at the university's request", "For example the Bursary or the Registry. All her courses are held until the university clears her."],
              ["CONDUCT", "Exam conduct case not yet decided", "Released when the misconduct panel decides the case."],
            ] as const
          ).map(([k, l, h]) => (
            <label key={k} className="flex min-h-12 cursor-pointer items-start gap-3 py-2">
              <input type="radio" name="reason" className="mt-1 size-5 accent-[var(--brand)]" checked={reason === k} onChange={() => setReason(k)} />
              <span className="flex flex-col">
                <span className="text-body-lg text-ink">{l}</span>
                <span className="text-body-sm text-ink-2">{h}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <TextArea label={reason === "CONDUCT" ? "The case" : "Who asked, and why"} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} error={act.fields.note} placeholder={reason === "CONDUCT" ? "e.g. MTH 211 online exam · with the misconduct panel" : "e.g. On the Bursary's list of 2 Jul"} />
        {act.error && !act.fields.note && !act.fields.studentId ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      </Panel>
    </>
  );
}
