import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import type { Forum, Paged, Thread } from "@/lib/types-b9";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { SearchBox } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";
import { NewThread } from "./forum-actions";

type SP = Record<string, string | string[] | undefined>;

/**
 * F-01 / FM-00 a course forum's threads: pinned first, then newest activity. Chips All, Unanswered, Pinned, Mine (and
 * Reported for moderators), live search, "Ask a question" (moderators can pin it as the forum rules). `here` is this page's
 * address (the course page's Forum tab, or the forum page); `threadBase` is where a thread opens.
 */
export async function ForumThreads({ forum, sp, here, threadBase, extra = {} }: { forum: Forum; sp: SP; here: string; threadBase: string; extra?: Record<string, string> }) {
  const mod = forum.myRole === "MODERATOR";
  const filter = one(sp, "filter") || "ALL";
  const q = one(sp, "q");
  const page = Number(one(sp, "page")) || 0;
  const res = await apiGet<Paged<Thread>>(`/support/forums/${forum.id}/threads${qs({ filter, q, page, size: 20 })}`).then(expectSession);
  const link = (over: Record<string, string | number | null>) => `${here}${qs({ ...extra, filter: filter === "ALL" ? null : filter, q: q || null, ...over })}`;
  const chips = [
    { key: "ALL", label: `All (${forum.counts.threads})` },
    { key: "UNANSWERED", label: `Unanswered (${forum.counts.unanswered})` },
    { key: "PINNED", label: `Pinned (${forum.counts.pinned})` },
    { key: "MINE", label: "Mine" },
    ...(mod ? [{ key: "REPORTED", label: `Reported (${forum.counts.reported ?? 0})` }] : []),
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="min-w-0 flex-1 text-body text-ink-2">
          {forum.course.code} forum{forum.semester ? ` · ${forum.semester.label}` : ""}. {mod ? "You moderate this forum." : forum.myRole === "READER" ? "You can read this forum." : "Seen by the course's students, the facilitators and your lecturer."}
        </p>
        {forum.myRole !== "READER" ? <NewThread forumId={forum.id} moderator={mod} threadBase={threadBase} /> : null}
      </div>
      <ChipLinks label="Show threads" active={filter} chips={chips.map((c) => ({ ...c, href: link({ filter: c.key === "ALL" ? null : c.key, page: null }) }))} />
      <LiveSearchForm action={here} label="Search the forum" className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {Object.entries(extra).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {filter !== "ALL" ? <input type="hidden" name="filter" value={filter} /> : null}
        <SearchBox defaultValue={q} placeholder="Search questions and replies" label="Search the forum" />
      </LiveSearchForm>
      {!res.ok ? (
        <LoadFailed result={res} what="the forum" />
      ) : res.data.items.length ? (
        <>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {res.data.items.map((t) => (
              <li key={t.id}>
                <Link href={`${threadBase}/${t.id}`} className="flex items-start gap-3 p-4 hover:bg-subtle">
                  <Icon name={t.pinned ? "flag" : "forum"} className={t.pinned ? "mt-0.5 text-warning" : "mt-0.5 text-brand"} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-label-lg text-ink">{t.title}</span>
                    <span className="flex flex-wrap items-center gap-2 text-body-sm text-ink-2">
                      {t.pinned ? <Badge tone="warning">Pinned</Badge> : null}
                      {t.locked ? <Badge tone="neutral">Locked</Badge> : null}
                      {t.hidden ? <Badge tone="danger">Hidden</Badge> : null}
                      <span>
                        {t.author.name}
                        {t.author.role && t.author.role !== "Student" ? ` · ${t.author.role}` : ""}
                      </span>
                      {t.week ? <span>· Week {t.week}</span> : null}
                      <span>· {t.replies === 0 ? "No replies yet" : `${t.replies} repl${t.replies === 1 ? "y" : "ies"}`}</span>
                      {t.lastReplyLabel ? <span>· {t.lastReplyLabel}</span> : null}
                    </span>
                  </span>
                  <Icon name="chevron_right" className="text-icon-2" />
                </Link>
              </li>
            ))}
          </ul>
          <Pager page={page} size={res.data.size} total={res.data.total} href={(p) => link({ page: p || null })} noun="threads" />
        </>
      ) : (
        <p className="rounded-lg border border-line bg-surface p-5 text-body text-ink-2">
          {q ? `No threads match “${q}”. Try other words, or ask the question.` : filter === "UNANSWERED" ? "Every question has a reply." : filter === "REPORTED" ? "No reported posts. Well done, everyone." : filter === "MINE" ? "You have not asked or followed anything yet." : "No questions yet. Be the first to ask."}
        </p>
      )}
    </div>
  );
}
