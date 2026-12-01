"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, messageOf } from "@/lib/api/client";
import { fileSize, marks } from "@/lib/b8";
import { startUpload } from "@/lib/media-upload";
import { useAction } from "@/lib/use-action";
import type { MyAssessment, Receipt, UploadLink } from "@/lib/types-b8";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TextField } from "@/components/ui/text-field";

const MIME: Record<string, string> = { pdf: ".pdf,application/pdf", docx: ".docx", txt: ".txt,text/plain", jpg: ".jpg,.jpeg,image/jpeg", png: ".png,image/png" };

/** "PDF, DOCX or TXT". */
const typesLabel = (types: string[]) => {
  const up = types.map((t) => t.toUpperCase());
  return up.length > 1 ? `${up.slice(0, -1).join(", ")} or ${up[up.length - 1]}` : up[0] ?? "";
};

/**
 * AS-09 … AS-13 hand in work: choose a file (type and size checked before it is sent), the upload straight to storage with
 * its progress, then the receipt (AS-12, also emailed). Uploading again before the due time replaces it (version 2).
 */
export function SubmitWork({ a, late }: { a: MyAssessment; late: boolean }) {
  const router = useRouter();
  const as = a.assignment!;
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  function choose(f: File | undefined) {
    setError(null);
    setReceipt(null);
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (!as.allowedTypes.includes(ext)) {
      setError(`Upload a ${typesLabel(as.allowedTypes)} file.`);
      return;
    }
    if (f.size > as.maxFileMb * 1024 * 1024) {
      setError(`Your file is ${Math.ceil(f.size / 1024 / 1024)} MB; the limit is ${as.maxFileMb} MB. Save it smaller (for example as PDF) and try again.`);
      return;
    }
    setFile(f);
  }

  async function send() {
    if (!file) return;
    setError(null);
    setProgress(0);
    const link = await api<UploadLink>("POST", `/assessments/me/${a.id}/upload-link`, { fileName: file.name, size: file.size });
    if (!link.ok) {
      setProgress(null);
      setError(messageOf(link.error));
      return;
    }
    try {
      await startUpload({ protocol: "PUT", url: link.data.url, headers: link.data.headers }, file, (sent, total) => setProgress(Math.round((sent / total) * 100))).done;
    } catch {
      setProgress(null);
      setError("The upload did not finish. Check your connection and press Submit again; nothing was handed in.");
      return;
    }
    const done = await api<Receipt>("POST", `/assessments/me/${a.id}/submission`, { key: link.data.key, fileName: file.name });
    setProgress(null);
    if (!done.ok) {
      setError(messageOf(done.error));
      return;
    }
    setReceipt(done.data);
    setFile(null);
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <h2 className="text-h4 text-ink">{as.submission ? "Replace your work" : "Hand in your work"}</h2>
      {receipt ? (
        <Banner tone="success" title={`Submitted · receipt ${receipt.receiptCode}`}>
          {`${receipt.fileName} · ${fileSize(receipt.sizeBytes)} · ${receipt.submittedAtLabel ?? ""}${receipt.version > 1 ? ` · version ${receipt.version}` : ""}${receipt.late ? " · late" : ""}. We emailed you this receipt.`}
        </Banner>
      ) : null}
      {late ? <Banner tone="warning" title="The due time has passed">{`Late work is still accepted, marked late${as.latePenaltyPercent ? `, with ${as.latePenaltyPercent}% of the marks taken off` : ""}.`}</Banner> : null}
      <p className="text-body text-ink-2">{`${typesLabel(as.allowedTypes)} · up to ${as.maxFileMb} MB.${as.submission ? " Your new file replaces the one you handed in." : ""}`}</p>
      <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line-strong p-4 text-center hover:border-brand">
        <Icon name="upload_file" size={32} className="text-brand" />
        <span className="text-label-lg text-brand">{file ? file.name : "Choose a file"}</span>
        <span className="text-body-sm text-ink-2">{file ? fileSize(file.size) : "From this phone or computer"}</span>
        <input type="file" className="sr-only" accept={as.allowedTypes.map((t) => MIME[t] ?? `.${t}`).join(",")} disabled={progress != null} onChange={(e) => choose(e.target.files?.[0])} aria-label="Choose your file" />
      </label>
      {error ? <Banner tone="danger" title={error} /> : null}
      {progress != null ? <ProgressBar label={`Uploading ${progress}%`} value={progress} /> : null}
      <Button block disabled={!file} loading={progress != null} onClick={send} leadingIcon="upload">
        {as.submission ? "Submit the new file" : "Submit my work"}
      </Button>
    </section>
  );
}

/** AS-14 ask for more time (until 7 days after the due date); AS-15 sent, E-45 approved, E-46 declined are shown from `extension`. */
export function AskForMoreTime({ a }: { a: MyAssessment }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [askedFor, setAskedFor] = useState("");
  const [sent, setSent] = useState(false);

  async function send() {
    const r = await act.run("ask", "POST", `/assessments/me/${a.id}/extension-request`, { reason, askedFor });
    if (r.ok) {
      setSent(true);
      setOpen(false);
      router.refresh();
    }
  }

  if (sent) return <Banner tone="success" title="Request sent">Your lecturer decides; we will email you and tell you in the app.</Banner>;
  if (!open) {
    return (
      <Button variant="secondary" leadingIcon="more_time" onClick={() => setOpen(true)} className="w-fit">
        Ask for more time
      </Button>
    );
  }
  return (
    <form
      noValidate
      className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <h3 className="text-h4 text-ink">Ask for more time</h3>
      <p className="text-body-sm text-ink-2">You can ask up to 7 days after the due date. A new date can be up to 7 days after your lecturer approves.</p>
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message} /> : null}
      <TextArea label="Why do you need more time?" value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} hint="Say what happened and when. Keep any proof (a clinic note) ready." />
      <TextField label="New date you are asking for" type="date" value={askedFor} onChange={(e) => setAskedFor(e.target.value)} error={act.fields.askedFor} />
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button type="submit" loading={act.busy === "ask"}>
          Send request
        </Button>
      </div>
    </form>
  );
}

/** AS-16 / AS-16c feedback once marks are released, with the late line ("8 − 1 late = 7 of 10"). */
export function Feedback({ a }: { a: MyAssessment }) {
  const sub = a.assignment?.submission;
  if (!sub || sub.status !== "RELEASED" || sub.finalMark == null) return null;
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6">
      <div className="flex items-baseline gap-3">
        <h2 className="flex-1 text-h4 text-ink">Your mark</h2>
        <span className="font-mono text-h2 text-ink tabular-nums">{`${marks(sub.finalMark)} of ${marks(a.totalMarks)}`}</span>
      </div>
      {sub.penalty ? <p className="text-body text-warning-ink">{`${marks(sub.mark)} − ${marks(sub.penalty)} for handing in late = ${marks(sub.finalMark)}`}</p> : null}
      {sub.criteria?.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {sub.criteria.map((c) => (
            <li key={c.title} className="flex flex-col gap-1 py-2">
              <span className="flex gap-2 text-body">
                <span className="flex-1 font-semibold text-ink">{c.title}</span>
                <span className="font-mono tabular-nums">{`${marks(c.marks)} of ${marks(c.maxMarks)}`}</span>
              </span>
              {c.level ? <span className="text-body-sm text-ink-2">{c.level}</span> : null}
              {c.comment ? <span className="text-body text-ink">{c.comment}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {sub.feedback ? (
        <div className="rounded-md bg-subtle p-3">
          <p className="text-label text-ink">Feedback</p>
          <p className="whitespace-pre-wrap text-body text-ink">{sub.feedback}</p>
        </div>
      ) : null}
    </section>
  );
}
