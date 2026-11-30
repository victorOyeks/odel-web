"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import { BOOKING_TYPES } from "@/lib/b10";
import type { ApiError } from "@/lib/types";
import type { TimetableEntry, TimetableRoom } from "@/lib/types-b10";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

export interface Option {
  id: string;
  label: string;
}

/** "2027-02-13" and "11:00" in Lagos time from an ISO instant. */
const lagos = (iso: string) => new Date(Date.parse(iso) + 3600_000).toISOString();
const today = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);

/** The page's message rides in the address (?done=) so it survives the timetable re-reading. */
function useDone() {
  const router = useRouter();
  return (msg: string) => {
    const u = new URL(window.location.href);
    u.searchParams.set("done", msg);
    router.replace(`${u.pathname}${u.search}`, { scroll: false });
    router.refresh();
  };
}

type Clash = ApiError & { freeRooms?: { id: string; name: string }[] };

/**
 * CT-02 book a room once or weekly; Move a booking (same form). A clash (409 room_busy) opens CT-02b, which offers the free
 * rooms at that time; a room out of use is refused with its reason.
 */
export function BookingForm({ centreId, rooms, courses, entry, roomId, label, variant = "primary", size = "md" }: { centreId: string; rooms: Option[]; courses: Option[]; entry?: TimetableEntry; roomId?: string; label: string; variant?: "primary" | "secondary" | "ghost"; size?: "sm" | "md" }) {
  const done = useDone();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [clash, setClash] = useState<Clash | null>(null);
  const init = () => ({
    roomId: roomId ?? rooms[0]?.id ?? "",
    type: entry?.type ?? "MEETING",
    courseId: "",
    title: entry?.title ?? "",
    date: entry ? lagos(entry.startsAt).slice(0, 10) : today(),
    startTime: entry ? lagos(entry.startsAt).slice(11, 16) : "10:00",
    endTime: entry ? lagos(entry.endsAt).slice(11, 16) : "12:00",
    weekly: false,
    weeks: "4",
  });
  const [f, setF] = useState(init);
  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => setF((x) => ({ ...x, [k]: v }));

  const send = async (room: string) => {
    setClash(null);
    const payload = { roomId: room, type: f.type, courseId: f.courseId || null, title: f.title, date: f.date, startTime: f.startTime, endTime: f.endTime, ...(entry ? {} : { repeatWeeks: f.weekly ? Number(f.weeks) || 1 : 1 }) };
    const r = entry
      ? await act.run<{ message?: string }>("save", "PUT", `/centre/bookings/${entry.id}`, payload)
      : await act.run<{ message?: string }>("save", "POST", `/centre/centres/${centreId}/bookings`, payload);
    if (r.ok) {
      setOpen(false);
      done(r.data.message ?? (entry ? "Booking moved" : "Room booked"));
    } else if (r.error.error === "room_busy") setClash(r.error as Clash);
  };

  return (
    <>
      <Button variant={variant} size={size} leadingIcon={entry ? "swap_horiz" : "add"} onClick={() => { act.reset(); setClash(null); setF(init()); setOpen(true); }}>
        {label}
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        variant="sheet"
        title={entry ? `Move ${entry.title}` : "Book a room"}
        description={entry ? entry.label : "For class viewing, a mock CBT, a meeting or revision. Tutorials and paper exams are added under In person."}
        busy={!!act.busy}
        onSubmit={() => send(f.roomId)}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button type="submit" loading={act.busy === "save"}>
              {entry ? "Move it" : f.weekly ? `Book for ${f.weeks} weeks` : "Book the room"}
            </Button>
          </>
        }
      >
        {clash ? (
          <section role="alert" className="flex flex-col gap-3 rounded-lg border-2 border-warning bg-warning-subtle p-4">
            <p className="text-label-lg text-ink">The room is busy then</p>
            <p className="text-body text-ink">{clash.message}</p>
            {clash.freeRooms?.length ? (
              <div className="flex flex-wrap gap-2">
                {clash.freeRooms.map((r) => (
                  <Button key={r.id} type="button" size="sm" loading={act.busy === "save"} onClick={() => { set("roomId", r.id); void send(r.id); }}>
                    {`Use ${r.name} instead`}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="text-body-sm text-ink-2">Change the time or the date, then try again.</p>
            )}
          </section>
        ) : act.error && !Object.keys(act.fields).length ? (
          <Banner tone="danger" title={act.error.message ?? "Not booked. Try again."} />
        ) : null}
        <SelectField label="Room" value={f.roomId} onChange={(e) => set("roomId", e.target.value)} error={act.fields.roomId}>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </SelectField>
        {!entry ? (
          <>
            <SelectField label="What for" value={f.type} onChange={(e) => set("type", e.target.value)} error={act.fields.type}>
              {BOOKING_TYPES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </SelectField>
            <SelectField label="Course (optional)" value={f.courseId} onChange={(e) => set("courseId", e.target.value)}>
              <option value="">No course</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </SelectField>
          </>
        ) : null}
        <TextField label="Title" placeholder="Tutors' meeting" value={f.title} onChange={(e) => set("title", e.target.value)} error={act.fields.title} />
        <TextField label="Date" type="date" min={today()} value={f.date} onChange={(e) => set("date", e.target.value)} error={act.fields.date} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Starts" type="time" value={f.startTime} onChange={(e) => set("startTime", e.target.value)} error={act.fields.startTime} />
          <TextField label="Ends" type="time" value={f.endTime} onChange={(e) => set("endTime", e.target.value)} error={act.fields.endTime} />
        </div>
        {!entry ? (
          <>
            <Checkbox label="Repeat every week" checked={f.weekly} onChange={(e) => set("weekly", e.target.checked)} hint="All or nothing: if any week clashes, nothing is booked." />
            {f.weekly ? <TextField label="For how many weeks" type="number" min={2} max={12} value={f.weeks} onChange={(e) => set("weeks", e.target.value)} error={act.fields.repeatWeeks} hint="Up to 12 weeks" /> : null}
          </>
        ) : null}
      </Panel>
    </>
  );
}

/** Cancel a booking: this one, or this one and every later one of its series. */
export function CancelBooking({ entry }: { entry: TimetableEntry }) {
  const done = useDone();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [series, setSeries] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" leadingIcon="block" onClick={() => { act.reset(); setReason(""); setSeries(false); setOpen(true); }}>
        Cancel
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title={`Cancel ${entry.title}`}
        description={entry.label}
        width="sm"
        busy={!!act.busy}
        onSubmit={async () => {
          const r = await act.run<{ message?: string }>("cancel", "POST", `/centre/bookings/${entry.id}/cancel`, { reason, series });
          if (r.ok) {
            setOpen(false);
            done(r.data.message ?? "Booking cancelled");
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Keep it
            </Button>
            <Button type="submit" variant="danger" loading={act.busy === "cancel"}>
              Cancel the booking
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not cancelled. Try again."} /> : null}
        <TextArea label="Why is it cancelled?" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} />
        {entry.seriesId ? <Checkbox label="Also cancel every later week of this series" checked={series} onChange={(e) => setSeries(e.target.checked)} /> : null}
      </Panel>
    </>
  );
}

/** CT-01b a room out of use (with the reason), and back in use. */
export function RoomUse({ centreId, room }: { centreId: string; room: TimetableRoom }) {
  const done = useDone();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (room.outOfUse)
    return (
      <span className="flex flex-col items-start gap-1">
        <Button
          variant="secondary"
          size="sm"
          leadingIcon="check_circle"
          loading={act.busy === "back"}
          onClick={async () => {
            const r = await act.run<{ message?: string }>("back", "POST", `/centre/centres/${centreId}/rooms/${room.id}/back-in-use`);
            if (r.ok) done(r.data.message ?? `${room.name} is back in use`);
          }}
        >
          Back in use
        </Button>
        {act.error ? <span className="text-body-sm text-danger">{act.error.message}</span> : null}
      </span>
    );
  return (
    <>
      <Button variant="ghost" size="sm" leadingIcon="construction" onClick={() => { act.reset(); setReason(""); setOpen(true); }}>
        Out of use
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title={`Mark ${room.name} out of use`}
        description="Nothing new can be booked there until it is back in use. Bookings already made stay: move them."
        width="sm"
        busy={!!act.busy}
        onSubmit={async () => {
          const r = await act.run<{ message?: string }>("out", "POST", `/centre/centres/${centreId}/rooms/${room.id}/out-of-use`, { reason });
          if (r.ok) {
            setOpen(false);
            done(r.data.message ?? `${room.name} is out of use`);
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "out"}>
              Mark out of use
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
        <TextField label="Why" placeholder="The roof is leaking" value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} />
      </Panel>
    </>
  );
}
