import Link from "next/link";
import { nameOf } from "@/lib/b7";
import type { MySessions } from "@/lib/types-b7";
import { Icon } from "@/components/ui/icon";

/** CI-01 on Home: a tutorial whose check-in is open now (or today's, once she is checked in). */
export function CheckInHomeCard({ s }: { s: MySessions }) {
  const open = s.items.find((x) => x.checkIn.open && !x.checkedInLabel);
  const done = !open ? s.items.find((x) => x.checkedInLabel) : null;
  const x = open ?? done;
  if (!x) return null;
  const title = (x as { title?: string }).title ?? (typeof x.course === "string" ? x.course : x.course.code);
  return (
    <Link href="/check-in" className={`flex flex-col gap-3 rounded-lg border-2 bg-surface p-4 hover:brightness-[0.98] sm:flex-row sm:items-center sm:p-5 ${open ? "border-brand" : "border-success"}`}>
      <span className={`flex size-12 shrink-0 items-center justify-center rounded-full ${open ? "bg-brand-subtle text-brand" : "bg-success-subtle text-success"}`}>
        <Icon name={open ? "photo_camera" : "check_circle"} size={24} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-label-lg text-ink">{open ? `Check-in is open · ${title}` : `${title} · ${x.checkedInLabel}`}</span>
        <span className="text-body text-ink-2">
          {x.label}
          {nameOf(x.room) ? ` · ${nameOf(x.room)}` : ""}
        </span>
      </span>
      {open ? (
        <span className="inline-flex items-center gap-1 text-label text-brand">
          Check in <Icon name="chevron_right" size={20} />
        </span>
      ) : null}
    </Link>
  );
}
