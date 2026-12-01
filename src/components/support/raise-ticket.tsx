"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import type { Attached, Category, Ticket } from "@/lib/types-b9";
import { Card } from "@/components/staff/load-state";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { TextField } from "@/components/ui/text-field";
import { AttachPicker } from "./attachments";

/**
 * H-04 / SH-02 raise a ticket: what it is about, the course if it is about one, a subject, the details and up to three
 * files. Then H-05 / E-50 "Ticket sent" with who answers first and the 48-hour clock (from the response).
 */
export function RaiseTicket({ categories, courses, base, firstLine, defaultSubject = "" }: { categories: Category[]; courses: { id: string; code: string; title: string }[]; base: string; firstLine: string; defaultSubject?: string }) {
  const [category, setCategory] = useState("");
  const [courseId, setCourseId] = useState("");
  const [subject, setSubject] = useState(defaultSubject);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attached[]>([]);
  const [sent, setSent] = useState<Ticket | null>(null);
  const act = useAction();

  if (sent) {
    return (
      <Card>
        <div className="flex flex-col items-start gap-3">
          <Icon name="check_circle" size={32} className="text-success" />
          <h2 className="text-h3 text-ink">Ticket sent</h2>
          <p className="text-body-lg text-ink" role="status">
            {sent.message ?? `Ticket ${sent.number} sent`}
          </p>
          <dl className="grid w-full grid-cols-1 gap-3 rounded-md bg-subtle p-4 sm:grid-cols-3">
            <div>
              <dt className="text-label-sm text-ink-2">Ticket</dt>
              <dd className="text-body text-ink">{sent.number}</dd>
            </div>
            <div>
              <dt className="text-label-sm text-ink-2">Who has it</dt>
              <dd className="text-body text-ink">{sent.who ?? sent.levelLabel}</dd>
            </div>
            <div>
              <dt className="text-label-sm text-ink-2">Answer within</dt>
              <dd className="text-body text-ink">{sent.clock?.label ?? "48 hours"}</dd>
            </div>
          </dl>
          <p className="text-body text-ink-2">We tell you in the bell and by email when someone answers. If nobody does within 48 hours, it moves up on its own.</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={`${base}/tickets/${sent.id}`}>Open the ticket</ButtonLink>
            <ButtonLink href={base} variant="secondary">
              Back to help
            </ButtonLink>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await act.run<Ticket>("send", "POST", "/support/my/tickets", { category, subject, body: text, courseId: courseId || null, attachments: files });
          if (r.ok) setSent(r.data);
        }}
      >
        <p className="text-body text-ink-2">{firstLine}</p>
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "The ticket was not sent. Try again."} /> : null}
        <SelectField label="What is it about?" value={category} onChange={(e) => setCategory(e.target.value)} error={act.fields.category} required>
          <option value="" disabled>
            Choose one
          </option>
          {categories.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </SelectField>
        {courses.length ? (
          <SelectField label="Which course? (optional)" value={courseId} onChange={(e) => setCourseId(e.target.value)} error={act.fields.courseId}>
            <option value="">Not about one course</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.title}
              </option>
            ))}
          </SelectField>
        ) : null}
        <TextField label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} error={act.fields.subject} maxLength={150} hint="In a few words, for example “Videos will not play since the update”." required />
        <TextArea label="What happened?" value={text} onChange={(e) => setText(e.target.value)} error={act.fields.body} rows={6} maxLength={5000} hint="What you did, what you saw, and on which phone or computer." required />
        <AttachPicker value={files} onChange={setFiles} error={act.fields.attachments} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" leadingIcon="send" loading={act.busy === "send"}>
            Send ticket
          </Button>
          <ButtonLink href={base} variant="ghost">
            Cancel
          </ButtonLink>
        </div>
      </form>
    </Card>
  );
}
