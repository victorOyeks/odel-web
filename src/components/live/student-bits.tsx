import Link from "next/link";
import { cn } from "@/lib/cn";
import { addDays, clock12, recordingHref, todayLagos } from "@/lib/b4";
import type { StudentClass } from "@/lib/types-b4";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

/** C-01 this week: seven day columns on wide screens; on phones only the days with classes (and today). */
export function WeekGrid({ from, items }: { from: string; items: StudentClass[] }) {
  const today = todayLagos();
  const days = DAYS.map((d, i) => ({ label: d, date: addDays(from, i) }));
  return (
    <ol className="grid gap-2 lg:grid-cols-7 lg:gap-0 lg:overflow-hidden lg:rounded-lg lg:border lg:border-line lg:bg-surface">
      {days.map((d) => {
        const mine = items.filter((c) => c.date === d.date).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        const isToday = d.date === today;
        return (
          <li
            key={d.date}
            className={cn(
              "flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 lg:min-h-80 lg:rounded-none lg:border-0 lg:border-r lg:last:border-r-0",
              isToday && "bg-brand-subtle lg:bg-brand-subtle",
              !mine.length && !isToday && "hidden lg:flex",
            )}
            aria-label={`${d.label} ${Number(d.date.slice(8))}${isToday ? ", today" : ""}`}
          >
            <p className={cn("text-overline", isToday ? "text-brand" : "text-ink-2")}>
              {isToday ? "TODAY · " : ""}
              {d.label} {Number(d.date.slice(8))}
            </p>
            {mine.length ? mine.map((c) => <DayBlock key={c.id} c={c} />) : <p className="text-body-sm text-ink-3">No classes</p>}
          </li>
        );
      })}
    </ol>
  );
}

function DayBlock({ c }: { c: StudentClass }) {
  const cancelled = c.status === "CANCELLED";
  const live = c.state === "LIVE" || c.state === "JOIN_OPEN";
  const ended = c.state === "ENDED";
  return (
    <Link
      href={`/live-classes/${c.id}`}
      className={cn(
        "flex flex-col gap-0.5 rounded-md p-2.5 hover:brightness-95",
        live ? "bg-brand text-white" : ended ? "bg-muted text-ink" : cancelled ? "bg-subtle text-ink" : "bg-brand-subtle text-ink lg:bg-subtle",
      )}
    >
      <span className={cn("font-mono text-label-sm", live ? "text-white/90" : "text-ink-2")}>{c.course.code}</span>
      <span className={cn("text-label", cancelled && "line-through")}>{c.title}</span>
      <span className={cn("text-body-sm", live ? "text-white/90" : "text-ink-2")}>
        {clock12(c.startTime)} – {clock12(c.endTime)}
      </span>
      {cancelled ? <Badge tone="danger" className="mt-1 w-fit">Cancelled</Badge> : null}
      {c.moved && !cancelled ? <Badge tone="info" className="mt-1 w-fit">Moved</Badge> : null}
      {live ? <span className="mt-1 text-label-sm">{c.state === "LIVE" ? "● Live now · Join" : "Join is open"}</span> : null}
      {ended && c.recording?.status === "PUBLISHED" ? <Badge tone="success" className="mt-1 w-fit">Recorded</Badge> : null}
      {ended && c.attendance ? <span className="text-body-sm text-ink-2">{c.attendance.status === "PRESENT" ? "Present" : "Absent"}</span> : null}
    </Link>
  );
}

/** One class as a row (C-01b list, Home). */
export function ClassRow({ c }: { c: StudentClass }) {
  const cancelled = c.status === "CANCELLED";
  const rec = recordingHref(c.recording);
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-sm text-ink-2">
          <span className="font-mono">{c.course.code}</span> · {c.lecturer}
        </p>
        <Link href={`/live-classes/${c.id}`} className={cn("text-label-lg text-ink hover:underline", cancelled && "line-through")}>
          {c.title}
        </Link>
        <p className="text-body text-ink-2">{c.whenLabel}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {cancelled ? <Badge tone="danger">Cancelled</Badge> : c.moved ? <Badge tone="info">Moved</Badge> : null}
        {c.state === "LIVE" ? <Badge tone="success">Live now</Badge> : c.state === "JOIN_OPEN" ? <Badge tone="warning">Join is open</Badge> : null}
        {c.state === "ENDED" && c.attendance ? <Badge tone={c.attendance.status === "PRESENT" ? "success" : "danger"}>{c.attendance.status === "PRESENT" ? `Present · ${c.attendance.minutes} min` : "Absent"}</Badge> : null}
        {c.state === "ENDED" && rec ? (
          <Link href={rec} className="inline-flex min-h-12 items-center gap-1 px-2 text-label text-brand hover:underline md:min-h-0">
            <Icon name="play_circle" size={16} /> Watch
          </Link>
        ) : (
          <Link href={`/live-classes/${c.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
            Open
          </Link>
        )}
      </div>
    </li>
  );
}
