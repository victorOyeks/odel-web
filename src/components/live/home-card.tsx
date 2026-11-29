import Link from "next/link";
import { recordingHref } from "@/lib/b4";
import type { LiveSummary, StudentClass } from "@/lib/types-b4";
import { Icon } from "@/components/ui/icon";
import { JoinBox } from "./join";

/** Home C-07 (backlog B15): live now, the next class, and a class she missed with its recording. */
export function LiveHomeCard({ s }: { s: LiveSummary }) {
  const main = s.liveNow ?? s.next;
  if (!main && !s.missed) return null;
  return (
    <section aria-labelledby="live-home" className="grid gap-4 lg:grid-cols-2">
      <h2 id="live-home" className="sr-only">
        Live classes
      </h2>
      {main ? <Main c={main} live={!!s.liveNow} /> : null}
      {s.missed ? <Missed c={s.missed} /> : null}
    </section>
  );
}

function Main({ c, live }: { c: StudentClass; live: boolean }) {
  return (
    <div className={`flex flex-col gap-3 rounded-lg border p-4 sm:p-5 ${live ? "border-brand bg-brand-subtle" : "border-line bg-surface"}`}>
      <p className="flex items-center gap-2 text-label text-ink-2">
        <Icon name="videocam" className="text-brand" />
        {live ? "Live now" : c.state === "JOIN_OPEN" ? "Starting soon" : "Next live class"}
      </p>
      <Link href={`/live-classes/${c.id}`} className="flex flex-col gap-0.5 hover:underline">
        <span className="text-label-lg text-ink">
          {c.course.code} · {c.title}
        </span>
        <span className="text-body text-ink-2">
          {c.whenLabel}
          {c.lecturer ? ` · ${c.lecturer}` : ""}
        </span>
      </Link>
      <JoinBox c={c} compact />
    </div>
  );
}

function Missed({ c }: { c: StudentClass }) {
  const rec = recordingHref(c.recording);
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
      <p className="flex items-center gap-2 text-label text-ink-2">
        <Icon name="history" className="text-warning" /> You missed a class
      </p>
      <div className="flex flex-col gap-0.5">
        <span className="text-label-lg text-ink">
          {c.course.code} · {c.title}
        </span>
        <span className="text-body text-ink-2">
          {c.whenLabel}
          {c.attendance ? ` · ${c.attendance.label}` : ""}
        </span>
      </div>
      {rec ? (
        <Link href={rec} className="inline-flex h-12 w-fit items-center gap-2 rounded-md bg-brand px-4 text-label text-white hover:brightness-110 md:h-10">
          <Icon name="play_circle" /> Watch the recording
        </Link>
      ) : (
        <Link href={`/live-classes/${c.id}`} className="inline-flex min-h-12 w-fit items-center text-label text-brand hover:underline md:min-h-0">
          {c.recording?.label ?? "See the class"}
        </Link>
      )}
    </div>
  );
}
