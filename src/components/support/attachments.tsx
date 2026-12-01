"use client";

import { useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { fileSize } from "@/lib/b9";
import type { Attached, TicketAttachment, UploadLink } from "@/lib/types-b9";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

const MAX_FILES = 3;
const MAX_BYTES = 5_000_000;

/** Up to 3 files (PDF, JPG, PNG, 5 MB each), uploaded as soon as they are picked; the form sends their keys. */
export function AttachPicker({ value, onChange, error }: { value: Attached[]; onChange: (v: Attached[]) => void; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function add(files: FileList | null) {
    setProblem(null);
    if (!files?.length) return;
    let list = [...value];
    setBusy(true);
    for (const file of Array.from(files)) {
      if (list.length >= MAX_FILES) {
        setProblem("You can attach 3 files at most. Remove one to add another.");
        break;
      }
      if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) {
        setProblem(`${file.name} is not a PDF, JPG or PNG. Take a screenshot instead.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        setProblem(`${file.name} is ${fileSize(file.size)}. Files can be 5 MB at most.`);
        continue;
      }
      const link = await api<UploadLink>("POST", "/support/attachments/upload-link", { fileName: file.name, size: file.size });
      if (!link.ok) {
        setProblem(link.error.fields?.file ?? link.error.message ?? "We could not start the upload. Try again.");
        continue;
      }
      try {
        const put = await fetch(link.data.uploadUrl, { method: link.data.method ?? "PUT", headers: link.data.headers, body: file });
        if (!put.ok) throw new Error(String(put.status));
        list = [...list, { key: link.data.key, fileName: file.name }];
        onChange(list);
      } catch {
        setProblem(`${file.name} did not finish uploading. Check your connection and try again.`);
      }
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-label text-ink">Attachments (optional)</span>
      {value.length ? (
        <ul className="flex flex-col gap-1">
          {value.map((a) => (
            <li key={a.key} className="flex items-center gap-2 rounded-md bg-subtle px-3 py-2 text-body">
              <Icon name="description" size={20} className="text-icon-2" />
              <span className="min-w-0 flex-1 truncate">{a.fileName}</span>
              <button type="button" onClick={() => onChange(value.filter((x) => x.key !== a.key))} aria-label={`Remove ${a.fileName}`} className="flex size-10 items-center justify-center rounded-md text-icon hover:bg-surface">
                <Icon name="close" size={20} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" size="sm" leadingIcon="upload_file" loading={busy} disabled={value.length >= MAX_FILES} onClick={() => input.current?.click()}>
          Attach a file
        </Button>
        <span className="text-body-sm text-ink-2">PDF, JPG or PNG · 5 MB each · 3 at most</span>
      </div>
      <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple hidden onChange={(e) => add(e.target.files)} aria-label="Choose files to attach" />
      {problem || error ? <p className="text-body-sm text-danger">{problem ?? error}</p> : null}
    </div>
  );
}

/** Files on a message: each opens a 5-minute link fetched when clicked. */
export function AttachmentLinks({ items, base = "/support/attachments" }: { items: TicketAttachment[]; base?: string }) {
  const [problem, setProblem] = useState<string | null>(null);
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-1">
      <ul className="flex flex-wrap gap-2">
        {items.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              className="inline-flex min-h-10 items-center gap-2 rounded-md border border-line bg-surface px-3 text-body-sm text-brand hover:bg-subtle"
              onClick={async () => {
                setProblem(null);
                const r = await api<{ url: string }>("GET", `${base}/${a.id}`);
                if (r.ok) window.open(r.data.url, "_blank", "noopener");
                else setProblem(r.error.message ?? "We could not open the file. Try again.");
              }}
            >
              <Icon name="description" size={16} /> {a.fileName} · {fileSize(a.size)}
            </button>
          </li>
        ))}
      </ul>
      {problem ? <p className="text-body-sm text-danger">{problem}</p> : null}
    </div>
  );
}
