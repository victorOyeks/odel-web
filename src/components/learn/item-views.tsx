"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import type { MyItemDetail } from "@/lib/types-b3";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

const opened = (id: string) => api<{ done: boolean }>("POST", `/content/me/items/${id}/open`);

/**
 * L-09 PDF, converted slides or notes: the file size first, then open it in the browser's own viewer (new tab) or show it
 * here. Opening counts as done.
 */
export function DocumentView({ d }: { d: MyItemDetail }) {
  const f = d.file!;
  const [inline, setInline] = useState(false);
  const [done, setDone] = useState(!!d.item.progress?.done);
  const mark = async () => {
    const r = await opened(d.item.id);
    if (r.ok && r.data.done) setDone(true);
  };
  const isPdf = f.contentType === "application/pdf";
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-md bg-brand-subtle text-brand">
          <Icon name={d.item.kind === "SLIDES" ? "slideshow" : d.item.kind === "NOTES" ? "description" : "picture_as_pdf"} size={24} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-label-lg text-ink">{f.name}</p>
          <p className="text-body-sm text-ink-2">
            {isPdf ? "PDF" : "Original file"} · {f.sizeLabel}
            {d.item.pages ? ` · ${d.item.pages} pages` : ""}
            {f.converted ? " · made smaller for low data" : ""}
          </p>
        </div>
        {done ? <span className="text-label-sm text-success">Done</span> : null}
      </div>
      {!isPdf ? <Banner tone="info" title="This is the lecturer's original file">Your phone or computer needs an app that opens it (PowerPoint, Word or a free office app).</Banner> : null}
      <div className="flex flex-col gap-3 sm:flex-row">
        <a
          href={f.url}
          target="_blank"
          rel="noopener"
          onClick={() => void mark()}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-brand px-5 text-label-lg text-white hover:brightness-110"
        >
          <Icon name="open_in_new" /> Open {isPdf ? "PDF" : "file"} · {f.sizeLabel}
        </a>
        {isPdf && !inline ? (
          <Button
            variant="secondary"
            size="lg"
            leadingIcon="visibility"
            onClick={() => {
              setInline(true);
              void mark();
            }}
          >
            Show it on this page
          </Button>
        ) : null}
      </div>
      <p className="text-body-sm text-ink-3">Opening it downloads {f.sizeLabel}. The link works for 30 minutes; reload this page for a new one.</p>
      {inline ? <iframe src={f.url} title={d.item.title} className="h-[75dvh] w-full rounded-md border border-line" /> : null}
    </section>
  );
}

/** An audio item (lecture recording): plays only when she presses play; counts as done once started. */
export function AudioView({ d }: { d: MyItemDetail }) {
  const f = d.file!;
  const [on, setOn] = useState(false);
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <p className="text-body text-ink-2">Audio · {f.sizeLabel}. Nothing downloads until you press play.</p>
      {on ? (
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <audio controls autoPlay preload="none" src={f.url} className="w-full" />
      ) : (
        <Button
          size="lg"
          leadingIcon="play_arrow"
          onClick={() => {
            setOn(true);
            void opened(d.item.id);
          }}
        >
          Play · {f.sizeLabel}
        </Button>
      )}
    </section>
  );
}

/** L-05b open a link: the site, the lecturer's note and a data warning before she leaves the portal. */
export function LinkView({ d }: { d: MyItemDetail }) {
  const url = d.url ?? d.item.url ?? "";
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-md bg-brand-subtle text-brand">
          <Icon name="link" size={24} />
        </span>
        <div className="flex min-w-0 flex-col">
          <p className="text-label-lg text-ink">{d.item.linkHost ?? url}</p>
          <p className="truncate text-body-sm text-ink-2">{url}</p>
        </div>
      </div>
      {d.note ?? d.item.note ? (
        <div className="rounded-md bg-subtle p-3">
          <p className="text-label-sm text-ink-2">Why open it</p>
          <p className="text-body text-ink">{d.note ?? d.item.note}</p>
        </div>
      ) : null}
      <Banner tone="warning" title={d.warning ?? "This leaves the portal and uses your mobile data."} />
      <a href={url} target="_blank" rel="noopener noreferrer" onClick={() => void opened(d.item.id)} className="inline-flex h-12 w-fit items-center justify-center gap-2 rounded-md bg-brand px-5 text-label-lg text-white hover:brightness-110">
        <Icon name="open_in_new" /> Open link
      </a>
    </section>
  );
}

/** L-09b text page with "Mark as done and continue". */
export function PageView({ d, nextHref, weekHref }: { d: MyItemDetail; nextHref: string | null; weekHref: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const done = !!d.item.progress?.done;
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <div className="max-w-prose text-body-lg whitespace-pre-line text-ink">{d.body ?? d.item.note ?? ""}</div>
      {err ? <Banner tone="danger" title={err} /> : null}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          size="lg"
          leadingIcon="check"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            const r = await api("POST", `/content/me/items/${d.item.id}/done`);
            setBusy(false);
            if (!r.ok) return setErr(r.error.message ?? "We could not save that. Check your connection and try again.");
            router.push(nextHref ?? weekHref);
          }}
        >
          {done ? "Continue" : "Mark as done and continue"}
        </Button>
      </div>
    </section>
  );
}
