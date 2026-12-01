"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { InPersonSession } from "@/lib/types-b7";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

export interface Option {
  id: string;
  label: string;
}

const today = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);

/**
 * CD-05b add an in-person session; CD-05c edit it or cancel it (with a reason), students told by email and in-app. The
 * same form for both; `session` makes it an edit.
 */
export function SessionForm({ centreId, courses, rooms, session, label, variant = "primary", size = "md" }: { centreId: string; courses: Option[]; rooms: Option[]; session?: InPersonSession; label: string; variant?: "primary" | "secondary" | "ghost"; size?: "sm" | "md" }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  // The message rides in the address (?done=) so it survives the row re-drawing (a cancelled row loses its Edit button).
  const setToast = (msg: string) => {
    const u = new URL(window.location.href);
    u.searchParams.set("done", msg);
    router.replace(`${u.pathname}${u.search}`, { scroll: false });
  };
  const init = () => ({
    kind: session?.kind ?? "TUTORIAL",
    courseId: session?.course.id ?? "",
    title: session?.title ?? "",
    roomId: session?.room?.id ?? "",
    date: session?.date ?? today(),
    startTime: session?.startTime ?? "10:00",
    endTime: session?.endTime ?? "12:00",
    facilitator: session?.facilitator ?? "",
    lateAfterMinutes: String(session?.lateAfterMinutes ?? session?.checkIn.lateAfterMinutes ?? 15),
    tellStudents: true,
  });
  const [f, setF] = useState(init);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => setF((x) => ({ ...x, [k]: v }));
  const noun = f.kind === "PAPER_EXAM" ? "paper exam" : "tutorial";
  return (
    <>
      <Button variant={variant} size={size} leadingIcon={session ? "edit" : "add"} onClick={() => { act.reset(); setF(init()); setCancelling(false); setReason(""); setOpen(true); }}>
        {label}
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        variant="sheet"
        title={session ? (cancelling ? `Cancel ${session.title}` : `Edit ${session.title}`) : "Add an in-person session"}
        description={session ? `${session.label} · ${session.expected} students on the list` : "Students registered for the course at your centre are on its list."}
        busy={!!act.busy}
        onSubmit={async () => {
          if (session && cancelling) {
            const r = await act.run<InPersonSession & { message?: string }>("cancel", "POST", `/centre/sessions/${session.id}/cancel`, { reason, tellStudents: f.tellStudents });
            if (r.ok) {
              setOpen(false);
              setToast(r.data.message ?? `${session.title} cancelled`);
            }
            return;
          }
          const payload = { kind: f.kind, courseId: f.courseId, title: f.title || null, roomId: f.roomId || null, date: f.date, startTime: f.startTime, endTime: f.endTime, facilitator: f.facilitator || null, lateAfterMinutes: Number(f.lateAfterMinutes) || 15, tellStudents: f.tellStudents };
          const r = session ? await act.run<InPersonSession & { message?: string }>("save", "PUT", `/centre/sessions/${session.id}`, payload) : await act.run<InPersonSession & { message?: string }>("save", "POST", `/centre/centres/${centreId}/sessions`, payload);
          if (r.ok) {
            setOpen(false);
            setToast(r.data.message ?? (session ? `${r.data.title} changed` : `${r.data.title} added · ${r.data.expected} students on the list`));
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => (cancelling ? setCancelling(false) : setOpen(false))}>
              {cancelling ? "Back" : "Close"}
            </Button>
            {cancelling ? (
              <Button type="submit" variant="danger" loading={act.busy === "cancel"}>
                Cancel this {noun}
              </Button>
            ) : (
              <Button type="submit" loading={act.busy === "save"}>
                {session ? "Save changes" : `Add ${noun}`}
              </Button>
            )}
          </>
        }
      >
        {/* A busy room also marks the Room field; the banner says what is there and which rooms are free. */}
        {act.error && (!Object.keys(act.fields).length || act.error.error === "room_busy") ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
        {cancelling ? (
          <>
            <TextArea label="Why is it cancelled?" value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} rows={3} required hint="Students see this reason." />
            <Checkbox label={`Tell the ${session?.expected ?? ""} students (email and in-app)`} checked={f.tellStudents} onChange={(e) => set("tellStudents", e.target.checked)} />
          </>
        ) : (
          <>
            {!session ? (
              <SelectField label="Kind" value={f.kind} onChange={(e) => set("kind", e.target.value as "TUTORIAL" | "PAPER_EXAM")}>
                <option value="TUTORIAL">Tutorial or revision class</option>
                <option value="PAPER_EXAM">Paper exam sitting</option>
              </SelectField>
            ) : null}
            {!session ? (
              <SelectField label="Course" value={f.courseId} onChange={(e) => set("courseId", e.target.value)} error={act.fields.courseId} required>
                <option value="" disabled>
                  Choose the course
                </option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </SelectField>
            ) : null}
            <TextField label="Title (optional)" placeholder="MTH 211 revision tutorial" value={f.title} onChange={(e) => set("title", e.target.value)} error={act.fields.title} />
            <SelectField label="Room" value={f.roomId} onChange={(e) => set("roomId", e.target.value)} error={act.fields.roomId}>
              <option value="">No room yet</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </SelectField>
            <TextField label="Date" type="date" min={today()} value={f.date} onChange={(e) => set("date", e.target.value)} error={act.fields.date} required />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Starts" type="time" value={f.startTime} onChange={(e) => set("startTime", e.target.value)} error={act.fields.startTime} required />
              <TextField label="Ends" type="time" value={f.endTime} onChange={(e) => set("endTime", e.target.value)} error={act.fields.endTime} required />
            </div>
            <TextField label="Facilitator (optional)" placeholder="Mr Dele Ojo" value={f.facilitator} onChange={(e) => set("facilitator", e.target.value)} />
            <TextField label="Late after (minutes from the start)" type="number" min={0} max={120} value={f.lateAfterMinutes} onChange={(e) => set("lateAfterMinutes", e.target.value)} hint="Students who check in after this are marked late." />
            <Checkbox label={session ? "Tell the students about the change (email and in-app)" : "Tell the students on the list (email and in-app)"} checked={f.tellStudents} onChange={(e) => set("tellStudents", e.target.checked)} />
            {session ? (
              <div className="border-t border-line pt-3">
                <Button type="button" variant="ghost" leadingIcon="block" onClick={() => { act.reset(); setCancelling(true); }}>
                  Cancel this {noun}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </Panel>
    </>
  );
}
