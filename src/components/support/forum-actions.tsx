"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { Forum, Post, ReportedPost, Thread, ThreadPage } from "@/lib/types-b9";
import { Toast } from "@/components/b7/client-bits";
import { Card } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { cn } from "@/lib/cn";

/** F-03 / FM-00b "Ask a question": title, details, the week (optional); moderators can pin and lock it (the forum rules). */
export function NewThread({ forumId, moderator, threadBase }: { forumId: string; moderator: boolean; threadBase: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [week, setWeek] = useState("");
  const [pinned, setPinned] = useState(false);
  const [locked, setLocked] = useState(false);
  const act = useAction();
  return (
    <>
      <Button leadingIcon="add" onClick={() => { act.reset(); setOpen(true); }}>
        {moderator ? "New post" : "Ask a question"}
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        variant="sheet"
        title={moderator ? "New post" : "Ask a question"}
        description="Seen by the course's students, the facilitators and the lecturer. Never post assignment answers."
        busy={act.busy === "post"}
        onSubmit={async () => {
          const r = await act.run<Thread>("post", "POST", `/support/forums/${forumId}/threads`, { title, body: text, week: week ? Number(week) : null, pinned, locked });
          if (r.ok) {
            setOpen(false);
            router.push(`${threadBase}/${r.data.id}?posted=1`);
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" leadingIcon="send" loading={act.busy === "post"}>
              Post
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "It was not posted. Try again."} /> : null}
        <TextField label="Your question in one line" value={title} onChange={(e) => setTitle(e.target.value)} error={act.fields.title} maxLength={200} required />
        <TextArea label="Details" value={text} onChange={(e) => setText(e.target.value)} error={act.fields.body} rows={8} maxLength={10000} hint="Say which week and item, what you tried and what happened." required />
        <SelectField label="Week (optional)" value={week} onChange={(e) => setWeek(e.target.value)}>
          <option value="">Not about one week</option>
          {Array.from({ length: 15 }, (_, i) => (
            <option key={i + 1} value={String(i + 1)}>
              Week {i + 1}
            </option>
          ))}
        </SelectField>
        {moderator ? (
          <>
            <Checkbox label="Pin it at the top (the forum rules)" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            <Checkbox label="Lock it (no replies)" checked={locked} onChange={(e) => setLocked(e.target.checked)} />
          </>
        ) : null}
      </Panel>
    </>
  );
}

type Ask = { kind: "report" | "hide" | "warn"; post: Post } | null;

/**
 * F-02 / FM-03 a thread: posts, reply (locked threads refuse students), follow, report a post (F-04). Moderators also
 * hide, restore and warn per post, and pin or lock the thread. Hidden posts are only in a moderator's view.
 */
export function ThreadView({ initial, myRole, forumHref, posted }: { initial: ThreadPage; myRole: Forum["myRole"]; forumHref: string; posted?: boolean }) {
  const router = useRouter();
  const [thread, setThread] = useState(initial.thread);
  const [posts, setPosts] = useState(initial.posts);
  const [toast, setToast] = useState<string | null>(posted ? "Posted · you follow this thread" : null);
  const [text, setText] = useState("");
  const [ask, setAsk] = useState<Ask>(null);
  const [reason, setReason] = useState("");
  const act = useAction();
  const mod = myRole === "MODERATOR";
  const canReply = myRole !== "READER" && (!thread.locked || mod);

  function replacePost(p: Post) {
    setPosts((list) => list.map((x) => (x.id === p.id ? p : x)));
  }

  return (
    <div className="flex flex-col gap-4">
      <Toast text={toast} onClose={() => setToast(null)} />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h1 className="text-h2 text-ink">{thread.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-body-sm text-ink-2">
            {thread.pinned ? <Badge tone="warning">Pinned</Badge> : null}
            {thread.locked ? <Badge tone="neutral">Locked</Badge> : null}
            {thread.week ? <span>Week {thread.week} ·</span> : null}
            <span>{thread.replies === 0 ? "No replies yet" : `${thread.replies} repl${thread.replies === 1 ? "y" : "ies"}`}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {myRole !== "READER" ? (
            <Button
              variant="secondary"
              size="sm"
              leadingIcon="notifications"
              loading={act.busy === "follow"}
              onClick={async () => {
                const r = await act.run<{ following: boolean; message?: string }>("follow", thread.following ? "DELETE" : "POST", `/support/forums/threads/${thread.id}/follow`);
                if (r.ok) {
                  setThread({ ...thread, following: r.data.following });
                  setToast(r.data.message ?? (r.data.following ? "Following · we will tell you about new replies" : "You will not be told about new replies"));
                }
              }}
            >
              {thread.following ? "Following" : "Follow this thread"}
            </Button>
          ) : null}
          {mod ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                loading={act.busy === "pin"}
                onClick={async () => {
                  const r = await act.run<Thread>("pin", "PUT", `/support/forums/threads/${thread.id}`, { pinned: !thread.pinned });
                  if (r.ok) {
                    setThread({ ...thread, ...r.data });
                    setToast(r.data.pinned ? "Pinned at the top of the forum" : "No longer pinned");
                  }
                }}
              >
                {thread.pinned ? "Unpin" : "Pin"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={thread.locked ? "lock_open" : "lock"}
                loading={act.busy === "lock"}
                onClick={async () => {
                  const r = await act.run<Thread>("lock", "PUT", `/support/forums/threads/${thread.id}`, { locked: !thread.locked });
                  if (r.ok) {
                    setThread({ ...thread, ...r.data });
                    setToast(r.data.locked ? "Locked · students cannot reply" : "Unlocked · students can reply");
                  }
                }}
              >
                {thread.locked ? "Unlock" : "Lock"}
              </Button>
            </>
          ) : null}
        </div>
      </div>
      {act.error && !ask && !act.fields.body ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}

      <ol aria-label="Posts" className="flex flex-col gap-3">
        {posts.map((p) => (
          <li key={p.id} className={cn("flex flex-col gap-2 rounded-lg border p-4", p.hidden ? "border-danger-line bg-danger-subtle" : p.opening ? "border-line bg-surface" : "border-line bg-surface sm:ml-6")}>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-label text-ink">
                {p.author.name}
                {p.mine ? " (you)" : ""}
              </span>
              {p.author.role ? <span className="text-body-sm text-ink-2">{p.author.role}</span> : null}
              <span className="ml-auto text-body-sm text-ink-2">{p.atLabel}</span>
            </div>
            {p.hidden ? <p className="text-label-sm text-danger">Hidden from students{p.hiddenReason ? `: ${p.hiddenReason}` : ""}</p> : null}
            <p className="text-body whitespace-pre-wrap text-ink">{p.body}</p>
            <div className="flex flex-wrap gap-2">
              {!p.mine && myRole !== "READER" ? (
                p.reportedByMe ? (
                  <span className="text-body-sm text-ink-2">You reported this post</span>
                ) : (
                  <Button size="sm" variant="ghost" leadingIcon="flag" onClick={() => { act.reset(); setReason(""); setAsk({ kind: "report", post: p }); }}>
                    Report
                  </Button>
                )
              ) : null}
              {mod && !p.mine ? (
                <>
                  {p.hidden ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      leadingIcon="visibility"
                      loading={act.busy === `restore-${p.id}`}
                      onClick={async () => {
                        const r = await act.run<Post>(`restore-${p.id}`, "POST", `/support/forums/posts/${p.id}/restore`);
                        if (r.ok) {
                          replacePost(r.data);
                          setToast("Post restored · students can see it again");
                        }
                      }}
                    >
                      Restore
                    </Button>
                  ) : (
                    <Button size="sm" variant="ghost" leadingIcon="visibility_off" onClick={() => { act.reset(); setReason(""); setAsk({ kind: "hide", post: p }); }}>
                      Hide
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" leadingIcon="warning" onClick={() => { act.reset(); setReason(""); setAsk({ kind: "warn", post: p }); }}>
                    Warn the author
                  </Button>
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ol>

      {canReply ? (
        <Card title={mod ? "Reply as moderator" : "Your reply"}>
          <form
            className="flex flex-col gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await act.run<Post>("reply", "POST", `/support/forums/threads/${thread.id}/posts`, { body: text });
              if (r.ok) {
                setPosts((list) => [...list, r.data]);
                setThread({ ...thread, replies: thread.replies + 1 });
                setText("");
                setToast("Reply posted");
                router.refresh();
              }
            }}
          >
            <TextArea label="Reply" value={text} onChange={(e) => setText(e.target.value)} error={act.fields.body} rows={4} maxLength={10000} />
            <div>
              <Button type="submit" leadingIcon="send" loading={act.busy === "reply"}>
                Post reply
              </Button>
            </div>
          </form>
        </Card>
      ) : thread.locked && myRole !== "READER" ? (
        <Banner tone="info" icon="lock" title="This thread is locked" action={<Link href={forumHref}>Back to the forum to ask something else</Link>}>
          Start a new thread to ask something else.
        </Banner>
      ) : null}

      <Panel
        open={!!ask}
        onClose={() => setAsk(null)}
        width="sm"
        title={ask?.kind === "report" ? "Report this post" : ask?.kind === "hide" ? "Hide this post" : "Warn the author"}
        description={ask?.kind === "report" ? "A moderator looks at it. The author is not told who reported it." : ask?.kind === "hide" ? `Students stop seeing it. ${ask.post.author.name} is told why in the bell.` : `${ask?.post.author.name ?? "The author"} gets your warning by email and in the bell.`}
        busy={!!act.busy}
        onSubmit={async () => {
          if (!ask) return;
          const p = ask.post;
          if (ask.kind === "report") {
            const r = await act.run<{ message?: string }>("ask", "POST", `/support/forums/posts/${p.id}/report`, { reason });
            if (r.ok) {
              replacePost({ ...p, reportedByMe: true });
              setToast(r.data.message ?? "Thanks. A moderator will look at it.");
              setAsk(null);
            }
          } else if (ask.kind === "hide") {
            const r = await act.run<Post>("ask", "POST", `/support/forums/posts/${p.id}/hide`, { reason });
            if (r.ok) {
              replacePost({ ...p, ...r.data });
              setToast(`Post hidden · ${p.author.name} is told why`);
              setAsk(null);
            }
          } else {
            const r = await act.run("ask", "POST", `/support/forums/posts/${p.id}/warn`, { message: reason });
            if (r.ok) {
              setToast(`Warning sent to ${p.author.name}`);
              setAsk(null);
            }
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setAsk(null)}>
              Cancel
            </Button>
            <Button type="submit" variant={ask?.kind === "report" ? "primary" : "danger"} loading={act.busy === "ask"}>
              {ask?.kind === "report" ? "Report" : ask?.kind === "hide" ? "Hide post" : "Send warning"}
            </Button>
          </>
        }
      >
        {ask ? (
          <>
            {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
            <blockquote className="rounded-md bg-subtle p-3 text-body text-ink-2">{ask.post.body.slice(0, 200)}</blockquote>
            <TextArea
              label={ask.kind === "report" ? "Why? (optional)" : ask.kind === "hide" ? "Reason (the author reads it)" : "Your warning"}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              error={act.fields.reason ?? act.fields.message}
              rows={3}
              maxLength={500}
              placeholder={ask.kind === "warn" ? "Sharing answers breaks the course rules. Next time the post is removed and the ODeL office is told." : "Shares assignment answers"}
            />
          </>
        ) : null}
      </Panel>
    </div>
  );
}

/** FM-01 / FM-02 reported posts: hide, restore, dismiss (the reports were wrong) or warn. */
export function ReportsQueue({ items, done, readOnly, threadBase }: { items: ReportedPost[]; done: boolean; readOnly: boolean; threadBase: string }) {
  const router = useRouter();
  const [toast, setToast] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ kind: "hide" | "warn"; row: ReportedPost } | null>(null);
  const [text, setText] = useState("");
  const act = useAction();
  if (!items.length)
    return (
      <>
        <Toast text={toast} onClose={() => setToast(null)} />
        <p className="rounded-lg border border-line bg-surface p-5 text-body text-ink-2">{done ? "Nothing dealt with yet." : "No reported posts waiting. Reports appear here and in your bell."}</p>
      </>
    );
  return (
    <>
      <Toast text={toast} onClose={() => setToast(null)} />
      {act.error && !ask ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      <ul className="flex flex-col gap-3">
        {items.map((r) => (
          <li key={r.post.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`${threadBase}/${r.thread.id}`} className="text-label text-brand hover:underline">
                {r.thread.title}
              </Link>
              <Badge tone={r.status === "OPEN" ? "danger" : r.status === "HIDDEN" ? "warning" : "neutral"}>{r.status === "OPEN" ? `${r.reports} report${r.reports === 1 ? "" : "s"}` : r.status === "HIDDEN" ? "Hidden" : r.status === "WARNED" ? "Author warned" : "Dismissed"}</Badge>
            </div>
            <p className="text-body-sm text-ink-2">
              {r.post.author.name} · {r.post.atLabel} · Reasons: {r.reasons.join("; ") || "none given"}
            </p>
            <p className="rounded-md bg-subtle p-3 text-body whitespace-pre-wrap text-ink">{r.post.body}</p>
            {!readOnly ? (
              <div className="flex flex-wrap gap-2">
                {r.post.hidden ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={act.busy === `restore-${r.post.id}`}
                    onClick={async () => {
                      const x = await act.run(`restore-${r.post.id}`, "POST", `/support/forums/posts/${r.post.id}/restore`);
                      if (x.ok) {
                        setToast("Post restored");
                        router.refresh();
                      }
                    }}
                  >
                    Restore
                  </Button>
                ) : (
                  <Button size="sm" variant="danger" leadingIcon="visibility_off" onClick={() => { act.reset(); setText(r.reasons[0] ?? ""); setAsk({ kind: "hide", row: r }); }}>
                    Hide
                  </Button>
                )}
                {r.status === "OPEN" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={act.busy === `dismiss-${r.post.id}`}
                    onClick={async () => {
                      const x = await act.run(`dismiss-${r.post.id}`, "POST", `/support/forums/posts/${r.post.id}/dismiss`);
                      if (x.ok) {
                        setToast("Reports dismissed · the post stays");
                        router.refresh();
                      }
                    }}
                  >
                    Dismiss
                  </Button>
                ) : null}
                <Button size="sm" variant="secondary" leadingIcon="warning" onClick={() => { act.reset(); setText(""); setAsk({ kind: "warn", row: r }); }}>
                  Warn the author
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <Panel
        open={!!ask}
        onClose={() => setAsk(null)}
        width="sm"
        title={ask?.kind === "hide" ? "Hide this post" : "Warn the author"}
        description={ask?.kind === "hide" ? `Students stop seeing it. ${ask.row.post.author.name} is told why in the bell.` : `${ask?.row.post.author.name ?? "The author"} gets your warning by email and in the bell. The ODeL office sees it in conduct reports.`}
        busy={act.busy === "ask"}
        onSubmit={async () => {
          if (!ask) return;
          const x = ask.kind === "hide" ? await act.run("ask", "POST", `/support/forums/posts/${ask.row.post.id}/hide`, { reason: text }) : await act.run("ask", "POST", `/support/forums/posts/${ask.row.post.id}/warn`, { message: text });
          if (x.ok) {
            setToast(ask.kind === "hide" ? `Post hidden · ${ask.row.post.author.name} is told why` : `Warning sent to ${ask.row.post.author.name}`);
            setAsk(null);
            router.refresh();
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setAsk(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={act.busy === "ask"}>
              {ask?.kind === "hide" ? "Hide post" : "Send warning"}
            </Button>
          </>
        }
      >
        {act.error && ask && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
        <TextArea label={ask?.kind === "hide" ? "Reason (the author reads it)" : "Your warning"} value={text} onChange={(e) => setText(e.target.value)} error={act.fields.reason ?? act.fields.message} rows={3} maxLength={500} required />
      </Panel>
    </>
  );
}
