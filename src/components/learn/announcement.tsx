import type { Announcement } from "@/lib/types-b3";
import { Avatar } from "@/components/ui/avatar";
import { initialsOf } from "@/lib/b3";

/** An announcement as students and staff read it (L-04, L-13, T-05). */
export function AnnouncementCard({ a, footer }: { a: Announcement; footer?: React.ReactNode }) {
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
      <header className="flex items-start gap-3">
        <Avatar initials={a.author.initials ?? initialsOf(a.author.fullName)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="text-label-lg text-ink">{a.title}</h3>
          <p className="text-body-sm text-ink-2">
            {a.author.fullName} · {a.postedLabel}
            {a.edited ? " · edited" : ""}
            {a.audienceLabel ? ` · ${a.audienceLabel}` : ""}
          </p>
        </div>
      </header>
      <p className="text-body whitespace-pre-line text-ink">{a.body}</p>
      {footer}
    </article>
  );
}
