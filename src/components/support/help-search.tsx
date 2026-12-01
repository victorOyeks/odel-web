"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import type { Article, ArticleRow, ArticleSearch } from "@/lib/types-b9";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { SkeletonList } from "@/components/ui/skeleton";

/**
 * H-01 / H-02 / SH-01 help search: searches as she types (300 ms after the last key, 2 characters at least). The finished
 * search is sent once more with record=true when she presses Enter or leaves the box, so only real searches with no answer
 * are counted for the editors. No answer (E-49) offers "Raise a ticket" with her words as the subject.
 */
export function HelpSearch({ base, initial }: { base: string; initial: ArticleRow[] }) {
  const [q, setQ] = useState("");
  const [result, setResult] = useState<ArticleSearch | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  const recorded = useRef<string | null>(null);

  async function search(text: string, record: boolean) {
    const n = ++seq.current;
    // The recorded search repeats the one on screen: keep its result showing, so a tap on "Raise a ticket" (which blurs the box) still lands.
    if (!record) setLoading(true);
    setFailed(false);
    const r = await api<ArticleSearch>("GET", `/support/help/articles?q=${encodeURIComponent(text)}&size=20${record ? "&record=true" : ""}`);
    if (n !== seq.current) return;
    setLoading(false);
    if (r.ok) setResult(r.data);
    else setFailed(true);
  }

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) {
      seq.current++;
      return;
    }
    const timer = window.setTimeout(() => search(text, false), 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  function record() {
    const text = q.trim();
    if (text.length < 2 || recorded.current === text) return;
    recorded.current = text;
    search(text, true);
  }

  const searching = q.trim().length >= 2;
  const rows = searching ? (result?.items ?? []) : initial;

  return (
    <div className="flex flex-col gap-4">
      <form
        role="search"
        aria-label="Search help"
        onSubmit={(e) => {
          e.preventDefault();
          record();
        }}
      >
        <label className="relative flex items-center">
          <span className="sr-only">Search help articles</span>
          <Icon name="search" className="pointer-events-none absolute left-4 text-icon-2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onBlur={record}
            placeholder="Search help, for example “video will not play”"
            autoComplete="off"
            className="h-14 w-full rounded-full border border-line-strong bg-surface pr-4 pl-12 text-body-lg text-ink outline-none placeholder:text-ink-3 focus:border-focus"
          />
        </label>
      </form>

      {searching && loading && !result ? <SkeletonList rows={3} label="Searching" /> : null}
      {failed ? <Banner tone="danger" title="The search did not work." action={<Button size="sm" variant="secondary" onClick={() => search(q.trim(), false)}>Try again</Button>}>Check your connection and try again.</Banner> : null}

      {searching && result?.noAnswer && !loading ? (
        <section className="flex flex-col items-start gap-3 rounded-lg border border-line bg-surface p-5" aria-live="polite">
          <h2 className="text-h4 text-ink">No answer for “{q.trim()}”</h2>
          <p className="text-body text-ink-2">Try other words, or ask us. A real person answers, and we tell you when they do.</p>
          <ButtonLink href={`${base}/tickets/new?subject=${encodeURIComponent(q.trim())}`} leadingIcon="support_agent">
            Raise a ticket
          </ButtonLink>
        </section>
      ) : (
        <section aria-live="polite" aria-busy={loading || undefined} className="flex flex-col gap-2">
          <h2 className="text-h4 text-ink">{searching ? `${result?.total ?? 0} answer${result?.total === 1 ? "" : "s"} for “${q.trim()}”` : "Help articles"}</h2>
          {rows.length ? (
            <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
              {rows.map((a) => (
                <li key={a.id}>
                  <Link href={`${base}/articles/${a.id}`} className="flex items-start gap-3 p-4 hover:bg-subtle">
                    <Icon name="article" className="mt-0.5 text-brand" />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-label-lg text-ink">{a.title}</span>
                      {a.summary ? <span className="line-clamp-2 text-body-sm text-ink-2">{a.summary}</span> : null}
                      <span className="text-body-sm text-ink-3">{a.categoryLabel ?? a.category}</span>
                    </span>
                    <Icon name="chevron_right" className="text-icon-2" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : !searching ? (
            <p className="text-body text-ink-2">No articles yet. Raise a ticket and a person will answer.</p>
          ) : null}
        </section>
      )}
    </div>
  );
}

/** "Was this helpful?" Yes / No; voting again changes the vote. */
export function Helpful({ article }: { article: Article }) {
  const [vote, setVote] = useState<boolean | null>(article.myVote ?? null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function send(helpful: boolean) {
    setBusy(true);
    const r = await api<{ myVote: boolean; message?: string }>("POST", `/support/help/articles/${article.id}/helpful`, { helpful });
    setBusy(false);
    if (r.ok) {
      setVote(r.data.myVote);
      setMsg(r.data.message ?? "Thanks for telling us.");
    } else setMsg(r.error.message ?? "Your answer was not saved. Try again.");
  }
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
      <p className="text-label-lg text-ink">Was this helpful?</p>
      <div className="flex gap-3">
        <Button size="sm" variant={vote === true ? "primary" : "secondary"} aria-pressed={vote === true} disabled={busy} onClick={() => send(true)}>
          Yes
        </Button>
        <Button size="sm" variant={vote === false ? "primary" : "secondary"} aria-pressed={vote === false} disabled={busy} onClick={() => send(false)}>
          No
        </Button>
      </div>
      {msg ? (
        <p role="status" className="text-body-sm text-ink-2">
          {msg}
        </p>
      ) : null}
    </div>
  );
}
