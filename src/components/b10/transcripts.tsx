"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { TranscriptDetail, TranscriptRequest } from "@/lib/types-b10";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { Toast } from "@/components/b7/client-bits";

function Choice({ name, value, current, onPick, label, hint }: { name: string; value: string; current: string; onPick: (v: string) => void; label: string; hint?: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 ${current === value ? "border-2 border-brand bg-brand-subtle" : "border-line"}`}>
      <input type="radio" name={name} value={value} checked={current === value} onChange={() => onPick(value)} className="mt-1 size-5 accent-[var(--brand)]" />
      <span className="flex flex-col">
        <span className="text-label-lg text-ink">{label}</span>
        {hint ? <span className="text-body-sm text-ink-2">{hint}</span> : null}
      </span>
    </label>
  );
}

/** TR-01 ask for an official transcript (email, courier or collect) · TR-01b a student copy (watermarked, no receiver). */
export function RequestTranscript({ covers }: { covers?: string }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("OFFICIAL");
  const [delivery, setDelivery] = useState("EMAIL");
  const [f, setF] = useState({ receiverName: "", receiverEmail: "", address: "", purpose: "" });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const official = type === "OFFICIAL";
  const fee = official ? (delivery === "COURIER" ? 8500 : 5000) : 2000;
  return (
    <>
      <Button leadingIcon="add" onClick={() => { act.reset(); setOpen(true); }}>
        Request a transcript
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        variant="sheet"
        title="Request a transcript"
        description={covers ?? "Every semester you have results for, including those from before the portal."}
        busy={!!act.busy}
        onSubmit={async () => {
          const r = await act.run<TranscriptRequest>("send", "POST", "/results/me/transcripts", {
            type,
            delivery: official ? delivery : null,
            receiverName: official && delivery !== "COLLECT" ? f.receiverName : null,
            receiverEmail: official && delivery === "EMAIL" ? f.receiverEmail : null,
            address: official && delivery === "COURIER" ? f.address : null,
            purpose: f.purpose || null,
          });
          if (r.ok) router.push(`/results/transcripts/${r.data.id}?sent=1`);
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "send"}>
              {`Request · ₦${fee.toLocaleString("en-NG")}`}
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? (
          <Banner tone={act.error.error === "on_hold" ? "warning" : "danger"} title={act.error.error === "on_hold" ? "You cannot request a transcript yet" : act.error.error === "feature_off" ? "Transcripts are switched off" : "Not sent"}>
            {act.error.message ?? "Try again in a minute."}
          </Banner>
        ) : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-label text-ink">What do you need?</legend>
          <Choice name="type" value="OFFICIAL" current={type} onPick={setType} label="Official transcript · ₦5,000" hint="Signed and sealed by the Registry, sent to a school, employer or scholarship board." />
          <Choice name="type" value="STUDENT_COPY" current={type} onPick={setType} label="Student copy (not official) · ₦2,000" hint="Watermarked, for your own records. Ready to download within 2 working days." />
        </fieldset>
        {official ? (
          <>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-label text-ink">How should it be delivered?</legend>
              <Choice name="delivery" value="EMAIL" current={delivery} onPick={setDelivery} label="Email (sealed PDF)" hint="The receiver gets a link to the signed PDF and its verification code." />
              <Choice name="delivery" value="COURIER" current={delivery} onPick={setDelivery} label="Courier (printed and sealed) · + ₦3,500" hint="Within Nigeria." />
              <Choice name="delivery" value="COLLECT" current={delivery} onPick={setDelivery} label="Collect at the Registry" hint="Bring your ID card." />
            </fieldset>
            {delivery !== "COLLECT" ? <TextField label="Who receives it" placeholder="MTN Foundation Scholarships" value={f.receiverName} onChange={(e) => set("receiverName", e.target.value)} error={act.fields.receiverName} /> : null}
            {delivery === "EMAIL" ? <TextField label="Receiver's email address" type="email" placeholder="scholarships@mtnfoundation.org" value={f.receiverEmail} onChange={(e) => set("receiverEmail", e.target.value)} error={act.fields.receiverEmail} /> : null}
            {delivery === "COURIER" ? <TextArea label="Postal address" rows={3} value={f.address} onChange={(e) => set("address", e.target.value)} error={act.fields.address} /> : null}
          </>
        ) : null}
        <TextField label="What is it for? (optional)" placeholder="Scholarship application" value={f.purpose} onChange={(e) => set("purpose", e.target.value)} />
        <p className="text-body-sm text-ink-2">{`Fee ₦${fee.toLocaleString("en-NG")}. The Registry checks it within 5 working days and tells you by email and in the app.`}</p>
      </Panel>
    </>
  );
}

/** RX-02 actions: sign (with the verification code), hold with a reason and a message, release, reject. */
export function RegistryActions({ d }: { d: TranscriptDetail }) {
  const router = useRouter();
  const act = useAction();
  const [mode, setMode] = useState<null | "sign" | "hold" | "reject">(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const t = d.request;
  const done = (msg: string) => {
    setMode(null);
    setToast(msg);
    router.refresh();
  };
  const go = async (action: string, body?: unknown) => {
    const r = await act.run<TranscriptDetail>(action, "POST", `/results/transcripts/${t.id}/${action}`, body);
    if (!r.ok) return;
    if (action === "sign") done(`Signed · verification code ${r.data.request.code ?? ""}${t.delivery === "EMAIL" ? " · sent to the receiver" : ""}`);
    else if (action === "hold") done(`${t.number} on hold · ${d.student.fullName} is told`);
    else if (action === "release") done(`Hold released · ${t.number} is back to check`);
    else done(`${t.number} not issued · ${d.student.fullName} is told`);
  };
  const open = (m: typeof mode) => {
    act.reset();
    setReason("");
    setMessage("");
    setMode(m);
  };
  return (
    <>
      <Toast text={toast} onClose={() => setToast(null)} />
      {act.error && !mode ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      <div className="flex flex-wrap gap-2">
        {d.canSign ? (
          <Button leadingIcon="task_alt" onClick={() => open("sign")}>
            Sign and issue
          </Button>
        ) : null}
        {d.canRelease ? (
          <Button leadingIcon="lock_open" loading={act.busy === "release"} onClick={() => go("release")}>
            Release the hold
          </Button>
        ) : null}
        {d.canHold ? (
          <Button variant="secondary" leadingIcon="pause_circle" onClick={() => open("hold")}>
            Put on hold
          </Button>
        ) : null}
        {d.canReject ? (
          <Button variant="ghost" leadingIcon="block" onClick={() => open("reject")}>
            Do not issue
          </Button>
        ) : null}
      </div>
      <Dialog
        open={mode === "sign"}
        onClose={() => setMode(null)}
        title={`Sign ${t.number}?`}
        icon="task_alt"
        iconClassName="text-brand"
        alert
        actions={
          <>
            <Button variant="ghost" onClick={() => setMode(null)}>
              Cancel
            </Button>
            <Button loading={act.busy === "sign"} onClick={() => go("sign")}>
              Sign now
            </Button>
          </>
        }
      >
        <p className="text-body-lg text-ink-2">
          {`Signing creates the verification code and ${t.type === "STUDENT_COPY" ? `lets ${d.student.fullName} download her watermarked copy` : t.delivery === "EMAIL" ? `emails ${t.receiverName ?? "the receiver"} a link to the signed PDF` : t.delivery === "COURIER" ? "makes the PDF ready to print and seal for the courier" : "makes it ready to collect at the Registry"}. ${d.student.fullName} is told.`}
        </p>
        {act.error ? <Banner tone="danger" title={act.error.message ?? "Not signed. Try again."} /> : null}
      </Dialog>
      <Panel
        open={mode === "hold" || mode === "reject"}
        onClose={() => setMode(null)}
        title={mode === "hold" ? `Put ${t.number} on hold` : `Do not issue ${t.number}`}
        description={mode === "hold" ? "The student sees the reason and your message, and can fix it." : "The student sees the reason. Arrange a refund if she paid."}
        busy={!!act.busy}
        onSubmit={() => go(mode!, mode === "hold" ? { reason, message } : { reason })}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setMode(null)}>
              Cancel
            </Button>
            <Button type="submit" variant={mode === "reject" ? "danger" : "primary"} loading={act.busy === mode}>
              {mode === "hold" ? "Put on hold" : "Do not issue"}
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
        <TextField label="Reason" placeholder={mode === "hold" ? "The receiver's details need confirming" : "Results not yet complete"} value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} />
        {mode === "hold" ? <TextArea label="Message to the student (optional)" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} hint="Say what she should do, like confirm the receiver's email address." /> : null}
      </Panel>
    </>
  );
}
