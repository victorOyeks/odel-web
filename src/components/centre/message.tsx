"use client";

import { useState } from "react";
import Link from "next/link";
import { useAction } from "@/lib/use-action";
import type { CentreMessage, ListFilter } from "@/lib/types-b7";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

const NOTE = "Sent by email and in the portal's bell. No SMS.";

/**
 * CD-08 / CD-08b: a message to students of one centre. The browser names the ticked students or the filter; the server works
 * out the recipients (never email addresses here). After sending: "Message sent to 3 students" with a link to the delivery.
 */
export function MessageStudents({ centreId, to, audience, label, size = "md", variant = "primary", defaultSubject = "", disabled }: { centreId: string; to: { studentIds: string[] } | { filter: ListFilter }; audience: string; label: string; size?: "sm" | "md"; variant?: "primary" | "secondary"; defaultSubject?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState(defaultSubject);
  const [text, setText] = useState("");
  const [sent, setSent] = useState<CentreMessage | null>(null);
  const act = useAction();
  return (
    <>
      <Button variant={variant} size={size} leadingIcon="mail" disabled={disabled} onClick={() => { act.reset(); setOpen(true); }}>
        {label}
      </Button>
      {sent ? (
        <span role="status" className="inline-flex flex-wrap items-center gap-2 text-body-sm text-success-ink">
          <Icon name="check_circle" size={16} /> {sent.message ?? "Message sent"} ·{" "}
          <Link href={`/staff/centre/messages/${sent.id}`} className="font-semibold text-brand hover:underline">
            See delivery
          </Link>
        </span>
      ) : null}
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        variant="sheet"
        title={label}
        description={
          <span className="flex flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-brand-subtle px-3 py-1 text-label text-brand">
              <Icon name="groups" size={16} /> To: {audience}
            </span>
            <span>{NOTE}</span>
          </span>
        }
        busy={act.busy === "send"}
        onSubmit={async () => {
          const r = await act.run<CentreMessage>("send", "POST", `/centre/centres/${centreId}/messages`, { to, subject, body: text });
          if (r.ok) {
            setSent(r.data);
            setOpen(false);
            setText("");
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" leadingIcon="send" loading={act.busy === "send"}>
              Send
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "The message was not sent. Try again."} /> : null}
        <TextField label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} error={act.fields.subject} maxLength={150} required />
        <TextArea label="Message" value={text} onChange={(e) => setText(e.target.value)} error={act.fields.body ?? act.fields.to} rows={8} maxLength={5000} required hint="Write as you would speak to them. Your name, role and centre are added at the end." />
      </Panel>
    </>
  );
}

/** DR-05 / DR-05b / DR-05c: the director writes to a course's lecturer (copy the HOD if she wants), its HOD, or a centre's coordinator. */
export function MessageStaff({ to, courseId, centreId, toLabel, label, hodName, size = "sm", variant = "secondary" }: { to: "LECTURER" | "HOD" | "COORDINATOR"; courseId?: string; centreId?: string; toLabel: string; label: string; hodName?: string | null; size?: "sm" | "md"; variant?: "primary" | "secondary" | "ghost" }) {
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [copyHod, setCopyHod] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const act = useAction();
  return (
    <>
      <Button variant={variant} size={size} leadingIcon="mail" onClick={() => { act.reset(); setOpen(true); }}>
        {label}
      </Button>
      {done ? (
        <span role="status" className="inline-flex items-center gap-1 text-body-sm text-success-ink">
          <Icon name="check_circle" size={16} /> {done}
        </span>
      ) : null}
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        variant="sheet"
        title={label}
        description={
          <span className="flex flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-brand-subtle px-3 py-1 text-label text-brand">
              <Icon name="person" size={16} /> To: {toLabel}
            </span>
            <span>{NOTE}</span>
          </span>
        }
        busy={act.busy === "send"}
        onSubmit={async () => {
          const r = await act.run<CentreMessage>("send", "POST", "/centre/messages/staff", { to, courseId, centreId, copyHod: to === "LECTURER" ? copyHod : false, subject, body: text });
          if (r.ok) {
            setDone(r.data.message ?? "Message sent");
            setOpen(false);
            setText("");
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" leadingIcon="send" loading={act.busy === "send"}>
              Send
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "The message was not sent. Try again."} /> : null}
        <TextField label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} error={act.fields.subject} maxLength={150} required />
        <TextArea label="Message" value={text} onChange={(e) => setText(e.target.value)} error={act.fields.body} rows={8} maxLength={5000} required />
        {to === "LECTURER" ? <Checkbox label={`Copy the HOD${hodName ? ` (${hodName})` : ""}`} checked={copyHod} onChange={(e) => setCopyHod(e.target.checked)} /> : null}
        {to === "HOD" ? <p className="text-body-sm text-ink-2">The course&apos;s lecturer is copied.</p> : null}
      </Panel>
    </>
  );
}
