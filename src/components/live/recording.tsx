"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import { bytesLabel, contentTypeOf } from "@/lib/b3";
import { RECORDING_TONE } from "@/lib/b4";
import { startUpload, type UploadHandle } from "@/lib/media-upload";
import type { StaffItem, UploadStart, WeekDetail, WeekSummary } from "@/lib/types-b3";
import type { LiveClass } from "@/lib/types-b4";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";

/** LC-05 … LC-05f: the recording's state with what she can do next. */
export function RecordingCard({ c, offeringId }: { c: LiveClass; offeringId: string | null }) {
  const router = useRouter();
  const act = useAction();
  const [attach, setAttach] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const r = c.recording;
  if (!r) return null;
  const s = r.status;
  const doIt = async (key: string, path: string) => {
    setFlash(null);
    const x = await act.run<LiveClass>(key, "POST", `/live/classes/${c.id}/recording/${path}`);
    if (x.ok) {
      setFlash(x.data.message ?? null);
      router.refresh();
    }
  };
  const ended = c.state === "ENDED";
  const canUpload = c.canEdit && ended && offeringId && ["MANUAL", "NOT_FOUND", "FAILED", "NOT_RECORDED", "WAITING"].includes(s);
  return (
    <section aria-labelledby="rec" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Icon name="movie" className="text-brand" />
        <h2 id="rec" className="flex-1 text-h4 text-ink">
          Recording
        </h2>
        {s !== "NONE" ? <Badge tone={RECORDING_TONE[s]}>{r.statusLabel}</Badge> : null}
      </div>
      {flash ? <Banner tone="success" title={flash} /> : null}
      {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      {s === "NONE" ? (
        <p className="text-body text-ink-2">{c.mode === "GOOGLE_MEET" ? "Press Record in Meet when you start. After the class we collect the recording from your Google Drive and post it to the course week." : "After the class, upload the recording to the course week and attach it here."}</p>
      ) : (
        <p className="text-body text-ink-2">{r.message}</p>
      )}
      {s === "WAITING" && r.checksLeft != null ? <p className="text-body-sm text-ink-3">{r.checksLeft} more checks in the next {Math.ceil(r.checksLeft / 2)} hours.</p> : null}
      {(s === "COPYING" || s === "PREPARING") ? (
        <p className="flex items-center gap-2 text-body-sm text-ink-2">
          <Icon name="progress_activity" size={16} className="spin" /> This page updates by itself.
        </p>
      ) : null}
      {s === "PUBLISHED" || s === "HIDDEN" ? (
        <p className="text-body-sm text-ink-2">
          Week {r.weekNumber ?? "?"}
          {r.durationSeconds ? ` · ${r.durationSeconds < 60 ? `${Math.round(r.durationSeconds)} s` : `${Math.round(r.durationSeconds / 60)} min`}` : ""}
          {r.sizeBytes ? ` · ${bytesLabel(r.sizeBytes)}` : ""}
        </p>
      ) : null}
      {c.canEdit ? (
        <div className="flex flex-wrap gap-2">
          {s === "PUBLISHED" && r.offeringId ? (
            <ButtonLink href={`/staff/teaching/${r.offeringId}/content`} size="sm" variant="secondary" leadingIcon="open_in_new">
              View on course page
            </ButtonLink>
          ) : null}
          {s === "PUBLISHED" ? (
            <Button size="sm" variant="ghost" leadingIcon="visibility_off" loading={act.busy === "hide"} onClick={() => doIt("hide", "hide")}>
              Hide from students
            </Button>
          ) : null}
          {s === "HIDDEN" ? (
            <Button size="sm" leadingIcon="visibility" loading={act.busy === "show"} onClick={() => doIt("show", "show")}>
              Show to students
            </Button>
          ) : null}
          {s === "FAILED" ? (
            <Button size="sm" leadingIcon="refresh" loading={act.busy === "retry"} onClick={() => doIt("retry", "retry")}>
              Try again
            </Button>
          ) : null}
          {canUpload ? (
            <Button size="sm" variant={s === "MANUAL" || s === "NOT_FOUND" ? "primary" : "secondary"} leadingIcon="upload" onClick={() => setAttach(true)}>
              Upload the recording
            </Button>
          ) : null}
          {ended && ["WAITING", "NOT_FOUND", "FAILED", "MANUAL"].includes(s) ? (
            <Button size="sm" variant="ghost" leadingIcon="videocam" loading={act.busy === "nr"} onClick={() => doIt("nr", "not-recorded")}>
              It was not recorded
            </Button>
          ) : null}
        </div>
      ) : null}
      {attach && offeringId ? <AttachPanel c={c} offeringId={offeringId} onClose={() => setAttach(false)} onDone={(m) => { setAttach(false); setFlash(m); router.refresh(); }} /> : null}
    </section>
  );
}

/** Hand upload (pasted-link classes, or Meet when nothing was found): a video into the course week, then attached to the class. */
function AttachPanel({ c, offeringId, onClose, onDone }: { c: LiveClass; offeringId: string; onClose: () => void; onDone: (message: string) => void }) {
  const [weeks, setWeeks] = useState<WeekSummary[] | null>(null);
  const [weekId, setWeekId] = useState("");
  const [videos, setVideos] = useState<StaffItem[]>([]);
  const [pick, setPick] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sent, setSent] = useState<{ sent: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handle = useRef<UploadHandle | null>(null);

  useEffect(() => {
    void api<{ items: WeekSummary[] }>("GET", `/content/offerings/${offeringId}/weeks`).then((r) => {
      if (!r.ok) return setError(r.error.message ?? "We could not load the course weeks. Close this and try again.");
      setWeeks(r.data.items);
      const before = r.data.items.filter((w) => w.opensOn && w.opensOn <= c.date);
      setWeekId((before[before.length - 1] ?? r.data.items[0])?.id ?? "");
    });
  }, [offeringId, c.date]);
  useEffect(() => {
    if (!weekId) return;
    void api<WeekDetail>("GET", `/content/weeks/${weekId}`).then((r) => setVideos(r.ok ? r.data.items.filter((i) => i.kind === "VIDEO" && i.status !== "FAILED") : []));
  }, [weekId]);
  useEffect(() => () => handle.current?.abort(), []);

  async function attachItem(itemId: string) {
    const r = await api<LiveClass>("PUT", `/live/classes/${c.id}/recording`, { itemId });
    if (!r.ok) throw new Error(r.error.message ?? "We could not attach the video. Try again.");
    return r.data.message ?? "Recording attached";
  }

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      if (file) {
        const start = await api<UploadStart>("POST", `/content/weeks/${weekId}/uploads`, { fileName: file.name, contentType: contentTypeOf(file), sizeBytes: file.size, title: `${c.title} · recording` });
        if (!start.ok) throw new Error(start.error.fields?.fileName ?? start.error.message ?? "We could not start the upload. Try again.");
        handle.current = startUpload(start.data.upload, file, (s, t) => setSent({ sent: s, total: t }));
        await handle.current.done.catch(() => {
          throw new Error("The upload stopped. Check your connection and press Upload again: it carries on from where it stopped.");
        });
        const fin = await api<StaffItem>("POST", `/content/items/${start.data.item.id}/uploaded`);
        if (!fin.ok) throw new Error(fin.error.message ?? "The file arrived but we could not finish it. Try again.");
        onDone(await attachItem(start.data.item.id));
      } else if (pick) {
        onDone(await attachItem(pick));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const pct = sent && sent.total ? Math.round((sent.sent / sent.total) * 100) : 0;
  return (
    <Panel
      open
      onClose={onClose}
      variant="sheet"
      title="Upload the recording"
      description="The video goes into the course week like any other video: we prepare it for low data, then students can watch it."
      busy={busy}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={!weekId || (!file && !pick)}>
            {file ? "Upload and attach" : "Attach"}
          </Button>
        </>
      }
    >
      {error ? <Banner tone="danger" title={error} /> : null}
      {weeks === null && !error ? (
        <p className="flex items-center gap-2 text-body text-ink-2">
          <Icon name="progress_activity" className="spin" /> Loading the course weeks…
        </p>
      ) : null}
      {weeks ? (
        weeks.length ? (
          <SelectField label="Course week" value={weekId} onChange={(e) => { setWeekId(e.target.value); setPick(""); }} hint="We picked the week the class falls in.">
            {weeks.map((w) => (
              <option key={w.id} value={w.id}>
                Week {w.number} · {w.title}
              </option>
            ))}
          </SelectField>
        ) : (
          <Banner tone="warning" title="This course has no weeks yet">
            Add a week in the course builder first, then come back.
          </Banner>
        )
      ) : null}
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-line-strong p-6 text-center hover:bg-subtle">
        <Icon name="cloud_upload" size={32} className="text-brand" />
        <span className="text-label-lg text-ink">{file ? file.name : "Choose the video file"}</span>
        <span className="text-body-sm text-ink-2">{file ? bytesLabel(file.size) : "MP4, MOV or WebM from Teams, Zoom or your computer"}</span>
        <input type="file" accept="video/*" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPick(""); }} />
      </label>
      {sent ? (
        <div className="flex flex-col gap-1">
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Upload">
            <div className="h-2 bg-brand" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-body-sm text-ink-2">
            {pct}% · {bytesLabel(sent.sent)} of {bytesLabel(sent.total)} · keep this page open
          </p>
        </div>
      ) : null}
      {videos.length && !file ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="pb-1 text-label text-ink">Or attach a video already in this week</legend>
          {videos.map((v) => (
            <label key={v.id} className="flex min-h-12 cursor-pointer items-center gap-3">
              <input type="radio" name="pick" value={v.id} checked={pick === v.id} onChange={() => setPick(v.id)} className="size-5 accent-[var(--brand)]" />
              <span className="flex flex-col">
                <span className="text-body-lg text-ink">{v.title}</span>
                <span className="text-body-sm text-ink-2">{v.meta}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}
    </Panel>
  );
}
