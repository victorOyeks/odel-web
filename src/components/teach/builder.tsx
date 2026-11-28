"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { KIND_ICON, STATUS_TONE, bytesLabel, contentTypeOf, isBusy, kindOfFile } from "@/lib/b3";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { startUpload, type UploadHandle } from "@/lib/media-upload";
import type { Offering, StaffItem, UploadStart, WeekDetail, WeekSummary } from "@/lib/types-b3";
import { useAction } from "@/lib/use-action";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

interface Upload {
  id: string;
  file: File;
  weekId: string;
  itemId: string | null;
  kind: "new" | "replace" | "again";
  status: "starting" | "uploading" | "finishing" | "done" | "failed";
  sent: number;
  total: number;
  error: string | null;
  handle: UploadHandle | null;
}

type Dlg =
  | null
  | { t: "addWeek" }
  | { t: "editWeek" }
  | { t: "link"; item?: StaffItem }
  | { t: "page"; item?: StaffItem }
  | { t: "rename"; item: StaffItem }
  | { t: "move"; item: StaffItem }
  | { t: "delete"; item: StaffItem }
  | { t: "upload" };

/** T-03 content editor: weeks on the left, the chosen week's items on the right, T-04 uploads in a side sheet. */
export function CourseBuilder({ o, weeks, week }: { o: Offering; weeks: WeekSummary[]; week: WeekDetail | null }) {
  const router = useRouter();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const pendingTarget = useRef<{ kind: "replace" | "again"; item: StaffItem } | null>(null);
  const base = `/staff/teaching/${o.id}/content`;
  const edit = o.canEdit;

  const say = useCallback(
    (m: string) => {
      setToast(m);
      router.refresh();
    },
    [router],
  );

  const patch = (id: string, p: Partial<Upload>) => setUploads((us) => us.map((u) => (u.id === id ? { ...u, ...p } : u)));

  async function run(u: Upload) {
    patch(u.id, { status: "starting", error: null, sent: 0 });
    const ct = contentTypeOf(u.file);
    const start =
      u.kind === "new"
        ? await api<UploadStart>("POST", `/content/weeks/${u.weekId}/uploads`, { fileName: u.file.name, contentType: ct, sizeBytes: u.file.size, title: null })
        : u.kind === "replace"
          ? await api<UploadStart>("POST", `/content/items/${u.itemId}/replace`, { fileName: u.file.name, contentType: ct, sizeBytes: u.file.size })
          : await api<UploadStart>("POST", `/content/items/${u.itemId}/upload-again`);
    if (!start.ok) return patch(u.id, { status: "failed", error: start.error.message ?? "We could not start the upload. Try again." });
    const itemId = start.data.item.id;
    patch(u.id, { itemId, status: "uploading" });
    router.refresh();
    const h = startUpload(start.data.upload, u.file, (sent, total) => patch(u.id, { sent, total }));
    patch(u.id, { handle: h });
    try {
      await h.done;
    } catch (e) {
      const aborted = e instanceof Error && e.message === "aborted";
      return patch(u.id, { status: "failed", handle: null, kind: "again", error: aborted ? "Cancelled. Upload again when you are ready." : "The connection dropped. What was sent is kept: press Resume." });
    }
    patch(u.id, { status: "finishing", handle: null });
    const fin = await api<StaffItem>("POST", `/content/items/${itemId}/uploaded`);
    if (!fin.ok) return patch(u.id, { status: "failed", kind: "again", error: fin.error.message ?? "We could not finish the upload. Upload it again." });
    patch(u.id, { status: "done" });
    router.refresh();
  }

  function add(files: FileList | File[], weekId: string) {
    const list = Array.from(files).map<Upload>((file) => ({ id: crypto.randomUUID(), file, weekId, itemId: null, kind: "new", status: "starting", sent: 0, total: file.size, error: null, handle: null }));
    setUploads((us) => [...list, ...us]);
    list.forEach((u) => void run(u));
  }

  // Keep the page open while bytes are moving.
  const moving = uploads.some((u) => u.status === "starting" || u.status === "uploading" || u.status === "finishing");
  useEffect(() => {
    if (!moving) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [moving]);

  // Re-check items that are being prepared somewhere else (video encoding, slide conversion).
  const waiting = !!week?.items.some((i) => isBusy(i.status));
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => router.refresh(), 10_000);
    return () => window.clearInterval(t);
  }, [waiting, router]);

  return (
    <div className="flex flex-col gap-4">
      {toast ? <Banner tone="success" title={toast} /> : null}
      {moving && dlg?.t !== "upload" ? (
        <Banner tone="info" icon="cloud_upload" title={`Uploading ${uploads.filter((u) => u.status === "uploading").length || 1} file(s)…`} action={<button type="button" className="underline" onClick={() => setDlg({ t: "upload" })}>Show uploads</button>}>
          Keep this page open. If the connection drops, the upload carries on from where it stopped.
        </Banner>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] lg:items-start">
        <nav aria-label="Weeks" className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface">
          {weeks.length ? (
            <ul>
              {weeks.map((w) => (
                <li key={w.id} className="border-b border-line last:border-0">
                  <Link href={`${base}?week=${w.id}`} scroll={false} aria-current={week?.id === w.id ? "page" : undefined} className={cn("flex flex-col gap-0.5 px-4 py-3 hover:bg-subtle", week?.id === w.id && "bg-brand-subtle")}>
                    <span className="text-label text-ink">
                      Week {w.number} · {w.title}
                    </span>
                    <span className={cn("text-body-sm", w.open ? "text-ink-2" : w.hidden || !w.opensOn ? "text-ink-3" : "text-warning-ink")}>{w.statusLabel}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-body text-ink-2">No weeks yet.</p>
          )}
          {edit ? (
            <div className="border-t border-line p-3">
              <Button variant="secondary" leadingIcon="add" block onClick={() => setDlg({ t: "addWeek" })}>
                Add week
              </Button>
            </div>
          ) : null}
        </nav>

        {week ? (
          <section aria-labelledby="week-title" className="flex min-w-0 flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="week-title" className="w-full min-w-0 text-h3 text-ink sm:w-auto sm:flex-1">
                Week {week.number} · {week.title}
              </h2>
              <Badge tone={week.hidden ? "neutral" : week.open ? "success" : week.opensOn ? "warning" : "neutral"}>{week.releaseLabel ?? (week.opensOn ? `Opens ${formatDate(week.opensOn, false)}` : "No open date")}</Badge>
              {edit ? (
                <Button size="sm" variant="ghost" leadingIcon="edit" onClick={() => setDlg({ t: "editWeek" })}>
                  Edit week
                </Button>
              ) : null}
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-label text-ink">Note to students</p>
              <p className="rounded-md border border-line px-3 py-2.5 text-body text-ink-2">{week.note || "No note. Add one with Edit week."}</p>
            </div>
            {week.items.length ? (
              <ul aria-label={`Week ${week.number} items`} className="flex flex-col gap-2">
                {week.items.map((it, idx) => (
                  <ItemRow
                    key={it.id}
                    it={it}
                    edit={edit}
                    first={idx === 0}
                    last={idx === week.items.length - 1}
                    upload={uploads.find((u) => u.itemId === it.id && u.status !== "done")}
                    panelOpen={dlg?.t === "upload"}
                    onMove={async (dir) => {
                      const ids = week.items.map((x) => x.id);
                      const j = idx + dir;
                      [ids[idx], ids[j]] = [ids[j], ids[idx]];
                      const r = await api("PUT", `/content/weeks/${week.id}/order`, { itemIds: ids });
                      if (r.ok) router.refresh();
                      else setToast(r.error.message ?? "Not moved. Refresh the page and try again.");
                    }}
                    onAction={async (a) => {
                      if (a === "rename") return setDlg(it.kind === "LINK" ? { t: "link", item: it } : it.kind === "PAGE" ? { t: "page", item: it } : { t: "rename", item: it });
                      if (a === "move") return setDlg({ t: "move", item: it });
                      if (a === "delete") return setDlg({ t: "delete", item: it });
                      if (a === "replace" || a === "again") {
                        pendingTarget.current = { kind: a, item: it };
                        if (fileInput.current) {
                          fileInput.current.accept = it.kind === "VIDEO" ? "video/*,.mkv,.avi" : ".pdf,.ppt,.pptx,.odp,.doc,.docx,.odt,.rtf,.mp3,.m4a,.aac,.ogg,.wav";
                          fileInput.current.click();
                        }
                        return;
                      }
                      const r = await api<StaffItem & { message?: string }>("POST", `/content/items/${it.id}/${a}`);
                      if (r.ok) say(r.data.message ?? (a === "hide" ? "Hidden from students" : "Visible to students"));
                      else setToast(r.error.message ?? "That did not work. Try again.");
                    }}
                  />
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line-strong p-6 text-center text-body text-ink-2">
                <Icon name="cloud_upload" size={32} className="text-icon-2" />
                {week.open ? "This week is open but empty: students see “Nothing here yet”." : week.opensOn ? `Week ${week.number} opens to students ${formatDate(week.opensOn, false)}. Add its materials before then.` : "Add this week's materials, then give it an open date."}
              </div>
            )}
            {edit ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" leadingIcon="upload" onClick={() => setDlg({ t: "upload" })}>
                  Upload files
                </Button>
                <Button variant="secondary" size="sm" leadingIcon="link" onClick={() => setDlg({ t: "link" })}>
                  Add link
                </Button>
                <Button variant="secondary" size="sm" leadingIcon="article" onClick={() => setDlg({ t: "page" })}>
                  Add text page
                </Button>
              </div>
            ) : null}
          </section>
        ) : (
          <section className="flex flex-col items-center gap-3 rounded-lg border border-line bg-surface p-8 text-center">
            <Icon name="menu_book" size={32} className="text-brand" />
            <h2 className="text-h4 text-ink">Start with week 1</h2>
            <p className="max-w-md text-body text-ink-2">Each week opens to students on its date. Add a week, then upload its videos, slides and notes.</p>
            {edit ? (
              <Button leadingIcon="add" onClick={() => setDlg({ t: "addWeek" })}>
                Add week
              </Button>
            ) : null}
          </section>
        )}
      </div>

      <input
        ref={fileInput}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const t = pendingTarget.current;
          e.target.value = "";
          if (!f || !t) return;
          const u: Upload = { id: crypto.randomUUID(), file: f, weekId: t.item.weekId, itemId: t.item.id, kind: t.kind, status: "starting", sent: 0, total: f.size, error: null, handle: null };
          setUploads((us) => [u, ...us]);
          setDlg({ t: "upload" });
          void run(u);
        }}
      />

      {week ? (
        <UploadSheet
          open={dlg?.t === "upload"}
          week={week}
          uploads={uploads.filter((u) => u.weekId === week.id)}
          onClose={() => setDlg(null)}
          onFiles={(fs) => add(fs, week.id)}
          onCancel={(u) => u.handle?.abort()}
          onRetry={(u) => void run({ ...u, kind: u.itemId ? "again" : "new" })}
          onClear={() => setUploads((us) => us.filter((u) => u.status !== "done" || u.weekId !== week.id))}
        />
      ) : null}
      {dlg?.t === "addWeek" ? <WeekDialog open offeringId={o.id} onClose={() => setDlg(null)} onSaved={(m, id) => {
        setDlg(null);
        setToast(m);
        router.push(`${base}?week=${id}`, { scroll: false });
        router.refresh();
      }} /> : null}
      {week && dlg?.t === "editWeek" ? (
        <WeekDialog open offeringId={o.id} week={week} onClose={() => setDlg(null)} onSaved={(m) => {
          setDlg(null);
          say(m);
        }} onDeleted={() => {
          setDlg(null);
          setToast(`Week ${week.number} deleted`);
          router.push(base, { scroll: false });
          router.refresh();
        }} />
      ) : null}
      {week && dlg?.t === "link" ? <LinkDialog open weekId={week.id} item={dlg.item} onClose={() => setDlg(null)} onSaved={(m) => { setDlg(null); say(m); }} /> : null}
      {week && dlg?.t === "page" ? <PageDialog open weekId={week.id} item={dlg.item} onClose={() => setDlg(null)} onSaved={(m) => { setDlg(null); say(m); }} /> : null}
      {dlg?.t === "rename" ? <RenameDialog item={dlg.item} onClose={() => setDlg(null)} onSaved={(m) => { setDlg(null); say(m); }} /> : null}
      {dlg?.t === "move" ? <MoveDialog item={dlg.item} weeks={weeks} onClose={() => setDlg(null)} onSaved={(m) => { setDlg(null); say(m); }} /> : null}
      {dlg?.t === "delete" ? <DeleteDialog item={dlg.item} week={week!} onClose={() => setDlg(null)} onDone={(m) => { setDlg(null); say(m); }} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- one item row with its menu

type ItemAction = "rename" | "hide" | "show" | "move" | "replace" | "again" | "delete";

function ItemRow({ it, edit, first, last, upload, panelOpen, onMove, onAction }: { it: StaffItem; edit: boolean; first: boolean; last: boolean; upload?: Upload; panelOpen: boolean; onMove: (dir: -1 | 1) => void; onAction: (a: ItemAction) => void }) {
  const [menu, setMenu] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const off = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", off);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);
  const file = it.kind !== "LINK" && it.kind !== "PAGE";
  const status = it.status === "PROCESSING" && it.kind === "VIDEO" ? "Preparing for low data" : it.statusLabel;
  const actions: { a: ItemAction; label: string; danger?: boolean }[] = [
    { a: "rename", label: it.kind === "LINK" || it.kind === "PAGE" ? "Edit" : "Rename" },
    { a: it.hidden ? "show" : "hide", label: it.hidden ? "Show to students" : "Hide from students" },
    { a: "move", label: "Move to another week" },
    ...(file && (it.status === "FAILED" || it.status === "UPLOADING") ? [{ a: "again" as const, label: it.status === "UPLOADING" ? "Resume upload (choose the file)" : "Upload again" }] : []),
    ...(file && it.status !== "UPLOADING" ? [{ a: "replace" as const, label: "Replace the file" }] : []),
    { a: "delete", label: "Delete", danger: true },
  ];
  return (
    <li className={cn("flex items-center gap-1.5 rounded-lg border p-2 sm:gap-2 sm:p-3", it.status === "FAILED" ? "border-danger-line bg-danger-subtle/40" : "border-line", it.hidden && "opacity-70")}>
      {edit ? (
        <span className="flex flex-col">
          <button type="button" aria-label={`Move ${it.title} up`} disabled={first} onClick={() => onMove(-1)} className="flex size-8 items-center justify-center rounded-md text-icon-2 hover:bg-subtle disabled:opacity-30">
            <Icon name="arrow_upward" size={16} />
          </button>
          <button type="button" aria-label={`Move ${it.title} down`} disabled={last} onClick={() => onMove(1)} className="flex size-8 items-center justify-center rounded-md text-icon-2 hover:bg-subtle disabled:opacity-30">
            <Icon name="arrow_downward" size={16} />
          </button>
        </span>
      ) : null}
      <Icon name={KIND_ICON[it.kind]} size={24} className="hidden shrink-0 text-brand sm:block" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-label text-ink">{it.title}</p>
        <p className="text-body-sm text-ink-2">{it.meta}</p>
        {it.status === "FAILED" && it.failure ? <p className="text-body-sm text-danger">{it.failure.message}</p> : null}
        {it.replacement ? <p className="text-body-sm text-ink-2">New file: {it.replacement.statusLabel.toLowerCase()} · students keep the old one until it is ready</p> : null}
        {/* One loader at a time: while the upload panel is open it shows the progress, and the row keeps only its "Uploading" status. */}
        {upload && upload.status === "uploading" && !panelOpen ? <UploadBar u={upload} /> : null}
        <span className="flex flex-wrap gap-1 pt-1 sm:hidden">
          {it.hidden ? <Badge tone="neutral">Hidden</Badge> : null}
          <Badge tone={STATUS_TONE[it.status]}>{status}</Badge>
        </span>
      </div>
      <div className="hidden shrink-0 items-center gap-1 sm:flex">
        {it.hidden ? <Badge tone="neutral">Hidden</Badge> : null}
        <Badge tone={STATUS_TONE[it.status]}>{status}</Badge>
      </div>
      {edit ? (
        <div ref={wrap} className="relative">
          <button type="button" aria-label={`More for ${it.title}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} className="flex size-10 items-center justify-center rounded-md text-icon hover:bg-subtle">
            <Icon name="more_vert" />
          </button>
          {menu ? (
            <div role="menu" className="absolute top-full right-0 z-30 flex w-60 flex-col rounded-lg border border-line bg-surface p-1 shadow-pop">
              {actions.map((x) => (
                <button
                  key={x.a}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    onAction(x.a);
                  }}
                  className={cn("flex min-h-11 items-center rounded-md px-3 text-left text-body hover:bg-subtle", x.danger ? "text-danger" : "text-ink")}
                >
                  {x.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function UploadBar({ u }: { u: Upload }) {
  const pct = u.total ? Math.round((u.sent / u.total) * 100) : 0;
  return (
    <span className="flex flex-col gap-1">
      <span className="text-body-sm text-ink-2">
        {bytesLabel(u.sent)} of {bytesLabel(u.total)} · {pct}%
      </span>
      <span className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`Uploading ${u.file.name}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span className="block h-1.5 bg-brand" style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

// ---------------------------------------------------------------- T-04 upload sheet

function UploadSheet({ open, week, uploads, onClose, onFiles, onCancel, onRetry, onClear }: { open: boolean; week: WeekDetail; uploads: Upload[]; onClose: () => void; onFiles: (f: FileList | File[]) => void; onCancel: (u: Upload) => void; onRetry: (u: Upload) => void; onClear: () => void }) {
  const [over, setOver] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const accept = (fs: FileList | File[]) => {
    const list = Array.from(fs);
    const wrong = list.filter((f) => !kindOfFile(f.name));
    setBad(wrong.length ? `${wrong.map((f) => f.name).join(", ")}: we cannot use ${wrong.length === 1 ? "this file" : "these files"}. Upload a video, audio, PDF, PowerPoint or Word file.` : null);
    const ok = list.filter((f) => kindOfFile(f.name));
    if (ok.length) onFiles(ok);
  };
  return (
    <Panel
      open={open}
      variant="sheet"
      onClose={onClose}
      title={`Upload to Week ${week.number}`}
      description="You can leave this panel; uploads carry on while this page is open. A dropped connection picks up where it stopped."
      footer={
        <>
          {uploads.some((u) => u.status === "done") ? (
            <Button type="button" variant="ghost" onClick={onClear}>
              Clear finished
            </Button>
          ) : null}
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          accept(e.dataTransfer.files);
        }}
        className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center", over ? "border-brand bg-brand-subtle" : "border-line-strong bg-subtle")}
      >
        <Icon name="cloud_upload" size={32} className="text-brand" />
        <span className="text-label-lg text-ink">Drag files here or choose files</span>
        <span className="text-body-sm text-ink-2">Videos up to 2 GB go straight to the video host and are prepared at 240p, 360p and 480p with audio only. Slides and Word notes become compressed PDFs. PDF up to 50 MB, audio up to 200 MB.</span>
        <input type="file" multiple className="sr-only" accept="video/*,.mkv,.avi,audio/*,.pdf,.ppt,.pptx,.odp,.doc,.docx,.odt,.rtf" onChange={(e) => e.target.files && (accept(e.target.files), (e.target.value = ""))} />
      </label>
      {bad ? <Banner tone="danger" title={bad} /> : null}
      {uploads.length ? (
        <ul className="flex flex-col gap-2">
          {uploads.map((u) => {
            const kind = kindOfFile(u.file.name);
            const pct = u.total ? Math.round((u.sent / u.total) * 100) : 0;
            const line =
              u.status === "starting"
                ? "Starting…"
                : u.status === "uploading"
                  ? `${bytesLabel(u.sent)} of ${bytesLabel(u.total)} · ${pct}%`
                  : u.status === "finishing"
                    ? "Uploaded · checking"
                    : u.status === "done"
                      ? kind === "VIDEO"
                        ? "Uploaded · preparing for low data (about 20 minutes)"
                        : kind === "SLIDES" || kind === "NOTES"
                          ? "Uploaded · converting to a compressed PDF"
                          : `Ready · ${bytesLabel(u.file.size)}`
                      : (u.error ?? "The upload stopped.");
            return (
              <li key={u.id} className={cn("flex items-center gap-3 rounded-lg border p-3", u.status === "failed" ? "border-danger-line" : "border-line")}>
                <Icon name={u.status === "failed" ? "error" : u.status === "done" ? "check_circle" : kind ? KIND_ICON[kind] : "upload_file"} size={24} className={u.status === "failed" ? "text-danger" : u.status === "done" ? "text-success" : "text-brand"} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="truncate text-label text-ink">{u.file.name}</p>
                  <p className={cn("text-body-sm", u.status === "failed" ? "text-danger" : "text-ink-2")}>{line}</p>
                  {u.status === "uploading" ? (
                    <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <span className="block h-1.5 bg-brand" style={{ width: `${pct}%` }} />
                    </span>
                  ) : null}
                </div>
                {u.status === "uploading" ? (
                  <Button size="sm" variant="ghost" onClick={() => onCancel(u)} aria-label={`Cancel ${u.file.name}`}>
                    Cancel
                  </Button>
                ) : u.status === "failed" ? (
                  <Button size="sm" variant="secondary" onClick={() => onRetry(u)}>
                    {u.itemId ? "Resume" : "Try again"}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </Panel>
  );
}

// ---------------------------------------------------------------- dialogs

function WeekDialog({ open, offeringId, week, onClose, onSaved, onDeleted }: { open: boolean; offeringId: string; week?: WeekDetail; onClose: () => void; onSaved: (msg: string, id: string) => void; onDeleted?: () => void }) {
  const act = useAction();
  const [f, setF] = useState({ title: week?.title ?? "", opensOn: week?.opensOn ?? "", note: week?.note ?? "", hidden: week?.hidden ?? false });
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="sm"
      title={week ? `Edit week ${week.number}` : "Add week"}
      description={week ? undefined : "It goes after the last week. Students see it from its open date."}
      busy={act.busy !== null}
      onSubmit={async () => {
        if (!f.title.trim()) return act.setFields({ title: "Give the week a title, like “Hashing”." });
        const body = { title: f.title.trim(), opensOn: f.opensOn || null, note: f.note.trim() || null, ...(week ? { hidden: f.hidden } : {}) };
        const r = week ? await act.run<WeekDetail>("save", "PUT", `/content/weeks/${week.id}`, body) : await act.run<WeekSummary & { message?: string }>("save", "POST", `/content/offerings/${offeringId}/weeks`, body);
        if (r.ok) onSaved((r.data as { message?: string }).message ?? (week ? "Week saved" : "Week added"), r.data.id);
      }}
      footer={
        <>
          {week && onDeleted ? (
            <Button
              type="button"
              variant="ghost"
              className="md:mr-auto"
              loading={act.busy === "delete"}
              onClick={async () => {
                const r = await act.run("delete", "DELETE", `/content/weeks/${week.id}`);
                if (r.ok) onDeleted();
              }}
            >
              Delete week
            </Button>
          ) : null}
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            {week ? "Save changes" : "Add week"}
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
      <TextField label="Title" value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Stacks and queues" error={act.fields.title} autoFocus />
      <TextField label="Opens to students on" type="date" value={f.opensOn} onChange={(e) => setF({ ...f, opensOn: e.target.value })} hint="Leave empty to decide later; students cannot see a week with no date." error={act.fields.opensOn} />
      <TextArea label="Note to students (optional)" value={f.note} maxLength={500} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Watch lecture 6 before Thursday's live class." error={act.fields.note} />
      {week ? <Checkbox label="Hide this week from students" hint="It stays here for you; students do not see it until you show it again." checked={f.hidden} onChange={(e) => setF({ ...f, hidden: e.target.checked })} /> : null}
    </Panel>
  );
}

function LinkDialog({ open, weekId, item, onClose, onSaved }: { open: boolean; weekId: string; item?: StaffItem; onClose: () => void; onSaved: (m: string) => void }) {
  const act = useAction();
  const [f, setF] = useState({ title: item?.title ?? "", url: item?.url ?? "", note: item?.note ?? "", warnData: item?.warnData ?? true });
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="sm"
      title={item ? "Edit link" : "Add a link"}
      busy={act.busy !== null}
      onSubmit={async () => {
        const body = { kind: "LINK", title: f.title.trim(), url: f.url.trim(), note: f.note.trim() || null, warnData: f.warnData };
        const r = item ? await act.run("save", "PUT", `/content/items/${item.id}`, body) : await act.run("save", "POST", `/content/weeks/${weekId}/items`, body);
        if (r.ok) onSaved(item ? "Link saved" : "Link added");
      }}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            {item ? "Save" : "Add link"}
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
      <TextField label="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Visualgo: linked lists" error={act.fields.title} autoFocus />
      <TextField label="Web address" type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://visualgo.net/en/list" error={act.fields.url} />
      <TextArea label="Why students should open it (optional)" value={f.note} maxLength={500} onChange={(e) => setF({ ...f, note: e.target.value })} error={act.fields.note} />
      <Checkbox label="Warn students it uses mobile data" checked={f.warnData} onChange={(e) => setF({ ...f, warnData: e.target.checked })} />
    </Panel>
  );
}

function PageDialog({ open, weekId, item, onClose, onSaved }: { open: boolean; weekId: string; item?: StaffItem; onClose: () => void; onSaved: (m: string) => void }) {
  const act = useAction();
  const [f, setF] = useState({ title: item?.title ?? "", body: item?.body ?? "" });
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="lg"
      title={item ? "Edit text page" : "Add a text page"}
      description="Plain text, under 10 KB for students. Blank lines start new paragraphs."
      busy={act.busy !== null}
      onSubmit={async () => {
        const body = { kind: "PAGE", title: f.title.trim(), body: f.body };
        const r = item ? await act.run("save", "PUT", `/content/items/${item.id}`, body) : await act.run("save", "POST", `/content/weeks/${weekId}/items`, body);
        if (r.ok) onSaved(item ? "Page saved" : "Page added");
      }}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            {item ? "Save" : "Add page"}
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
      <TextField label="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="How to prepare for Thursday's Q&A" error={act.fields.title} autoFocus />
      <TextArea label="Text" value={f.body} maxLength={20000} rows={12} onChange={(e) => setF({ ...f, body: e.target.value })} hint={`${f.body.length.toLocaleString("en-NG")} / 20,000`} error={act.fields.body} />
    </Panel>
  );
}

function RenameDialog({ item, onClose, onSaved }: { item: StaffItem; onClose: () => void; onSaved: (m: string) => void }) {
  const act = useAction();
  const [title, setTitle] = useState(item.title);
  return (
    <Panel
      open
      onClose={onClose}
      width="sm"
      title="Rename"
      busy={act.busy !== null}
      onSubmit={async () => {
        const r = await act.run("save", "PUT", `/content/items/${item.id}`, { title: title.trim() });
        if (r.ok) onSaved("Renamed");
      }}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            Save
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
      <TextField label="Title students see" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} error={act.fields.title} autoFocus />
    </Panel>
  );
}

function MoveDialog({ item, weeks, onClose, onSaved }: { item: StaffItem; weeks: WeekSummary[]; onClose: () => void; onSaved: (m: string) => void }) {
  const act = useAction();
  const others = weeks.filter((w) => w.id !== item.weekId);
  const [to, setTo] = useState(others[0]?.id ?? "");
  return (
    <Panel
      open
      onClose={onClose}
      width="sm"
      title={`Move “${item.title}”`}
      description="It goes to the end of that week. Students' progress on it is kept."
      busy={act.busy !== null}
      onSubmit={async () => {
        const r = await act.run<{ message?: string }>("move", "POST", `/content/items/${item.id}/move`, { weekId: to });
        if (r.ok) onSaved(r.data.message ?? "Moved");
      }}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "move"} disabled={!to}>
            Move
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not moved."} /> : null}
      {others.length ? (
        <SelectField label="Move to" value={to} onChange={(e) => setTo(e.target.value)} error={act.fields.weekId}>
          {others.map((w) => (
            <option key={w.id} value={w.id}>
              Week {w.number} · {w.title}
            </option>
          ))}
        </SelectField>
      ) : (
        <p className="text-body text-ink-2">Add another week first.</p>
      )}
    </Panel>
  );
}

function DeleteDialog({ item, week, onClose, onDone }: { item: StaffItem; week: WeekDetail; onClose: () => void; onDone: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Dialog
      open
      alert
      onClose={onClose}
      icon="delete"
      iconClassName="text-danger"
      title={`Delete Week ${week.number} ${item.title}?`}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              const r = await api("DELETE", `/content/items/${item.id}`);
              setBusy(false);
              if (r.ok) onDone(`Deleted “${item.title}”`);
              else setErr(r.error.message ?? "Not deleted. Try again.");
            }}
          >
            Delete
          </Button>
        </>
      }
    >
      Students lose access{item.openedBy ? `. ${item.openedBy} ${item.openedBy === 1 ? "has" : "have"} opened it` : ""}. This cannot be undone; hide it instead if you may need it again.
      {err ? <span className="mt-2 block text-danger">{err}</span> : null}
    </Dialog>
  );
}
