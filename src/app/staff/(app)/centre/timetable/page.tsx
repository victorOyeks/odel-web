import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import { timeLabel } from "@/lib/b10";
import type { Course } from "@/lib/types-b1";
import type { Timetable, TimetableEntry } from "@/lib/types-b10";
import { CentreHeader, CentreLoadFailed, CentreTabs, centreContext } from "@/components/centre/context";
import { BookingForm, CancelBooking, RoomUse } from "@/components/b10/timetable";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Room timetable" };

const KIND: Record<string, string> = { TUTORIAL: "Tutorial", PAPER_EXAM: "Paper exam", CLASS_VIEWING: "Class viewing", MOCK_CBT: "Mock CBT", MEETING: "Meeting", REVISION: "Revision", OTHER: "Other" };
const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const lagosDay = (iso: string) => new Date(Date.parse(iso) + 3600_000).toISOString().slice(0, 10);

/** CT-01 the room timetable of one centre, Monday to Sunday: sessions and bookings per room; CT-01b a room out of use; CT-02 book. */
export default async function RoomTimetable({ searchParams }: PageProps<"/staff/centre/timetable">) {
  const sp = await searchParams;
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const week = one(sp, "week");
  const [r, courses] = await Promise.all([
    apiGet<Timetable>(`/centre/centres/${c.centre.id}/timetable${qs({ weekOf: week })}`).then(expectSession),
    c.canWrite ? apiGet<{ items: Course[] }>("/academic/courses?size=200") : Promise.resolve(null),
  ]);
  if (!r.ok) return <CentreLoadFailed result={r} what="the room timetable" />;
  const d = r.data;
  const rooms = d.rooms.map((x) => ({ id: x.id, label: `${x.name} · ${x.seats} seats${x.outOfUse ? " · out of use" : ""}` }));
  const courseOpts = courses?.ok ? courses.data.items.map((x) => ({ id: x.id, label: `${x.code} · ${x.title}` })) : [];
  const base = "/staff/centre/timetable";
  const link = (w: string) => `${base}${qs({ centre: c.q ? c.centre.id : null, week: w })}`;
  const days = DAY.map((label, i) => ({ label, date: addDays(d.weekStart, i) }));
  const entry = (e: TimetableEntry, roomId: string) => (
    <li key={e.id} className={`flex flex-col gap-1 rounded-md border-l-4 p-2 ${e.kind === "SESSION" ? "border-brand bg-brand-subtle" : "border-accent bg-subtle"}`}>
      <span className="text-body-sm font-semibold text-ink">{`${timeLabel(e.startsAt)} – ${timeLabel(e.endsAt)}`}</span>
      <span className="text-body-sm text-ink">{e.title}</span>
      <span className="text-body-sm text-ink-2">{`${KIND[e.type] ?? e.type}${e.seriesId ? " · weekly" : ""}`}</span>
      {e.kind === "BOOKING" && d.canBook ? (
        <span className="flex flex-wrap gap-1">
          <BookingForm centreId={c.centre.id} rooms={rooms} courses={courseOpts} entry={e} roomId={roomId} label="Move" variant="ghost" size="sm" />
          <CancelBooking entry={e} />
        </span>
      ) : null}
    </li>
  );
  return (
    <>
      <CentreHeader
        c={c}
        path={base}
        title={`Room timetable · ${c.centre.name || d.centre.name}`}
        subtitle="Tutorials and paper exams (from In person) and room bookings, Monday to Sunday. Two uses of a room cannot overlap."
        actions={d.canBook ? <BookingForm centreId={c.centre.id} rooms={rooms} courses={courseOpts} label="Book a room" /> : null}
      />
      <CentreTabs c={c} active="timetable" />
      {one(sp, "done") ? <Banner tone="success" title={one(sp, "done")} /> : null}
      <nav aria-label="Week" className="flex flex-wrap items-center gap-2">
        <ButtonLink href={link(d.previousWeek)} variant="secondary" size="sm" leadingIcon="chevron_left">
          Previous week
        </ButtonLink>
        <span className="px-2 text-label-lg text-ink">{d.weekLabel}</span>
        <ButtonLink href={link(d.nextWeek)} variant="secondary" size="sm" trailingIcon="chevron_right">
          Next week
        </ButtonLink>
        {week ? (
          <ButtonLink href={link("")} variant="ghost" size="sm">
            This week
          </ButtonLink>
        ) : null}
      </nav>
      {!d.rooms.length ? (
        <Banner tone="info" title="This centre has no rooms yet">The ODeL office adds rooms in Academic setup → Centres. They show here once added.</Banner>
      ) : null}
      {d.rooms.map((room) => (
        <section key={room.id} aria-labelledby={`room-${room.id}`} className={`flex flex-col gap-3 rounded-lg border bg-surface p-4 ${room.outOfUse ? "border-warning" : "border-line"}`}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`room-${room.id}`} className="min-w-0 flex-1 text-h4 text-ink">{`${room.name} · ${room.seats} seats`}</h2>
            {room.outOfUse ? <Badge tone="warning">{`Out of use · ${room.outOfUse.reason}`}</Badge> : <Badge tone="success">In use</Badge>}
            {d.canBook ? <RoomUse centreId={c.centre.id} room={room} /> : null}
          </div>
          <div className="grid gap-2 md:grid-cols-7">
            {days.map((day) => {
              const items = room.entries.filter((e) => lagosDay(e.startsAt) === day.date);
              return (
                <div key={day.date} className={`flex flex-col gap-2 rounded-md border border-line p-2 ${items.length ? "" : "max-md:hidden"}`}>
                  <span className="text-label-sm text-ink-2">{`${day.label} ${Number(day.date.slice(8))}`}</span>
                  {items.length ? <ul className="flex flex-col gap-2">{items.map((e) => entry(e, room.id))}</ul> : <span className="text-body-sm text-ink-3">Free</span>}
                </div>
              );
            })}
          </div>
          {!room.entries.length ? <p className="text-body-sm text-ink-2 md:hidden">Free all week.</p> : null}
        </section>
      ))}
    </>
  );
}
