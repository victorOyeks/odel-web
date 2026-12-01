"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import { CHANNEL_LABEL, lagos } from "@/lib/b9";
import type { Template } from "@/lib/types-b9";
import { Toast } from "@/components/b7/client-bits";
import { Card } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextArea } from "@/components/ui/fields";
import { TextField } from "@/components/ui/text-field";
import { cn } from "@/lib/cn";

/**
 * NT-02 one message's templates: an Email tab and a Bell tab, the placeholders it may use (click to add), a preview with
 * sample data, save, and reset to the platform default. A placeholder the message does not have is refused by the API
 * (`unknown_placeholder`, shown under the text). The director and management read only.
 */
export function TemplateEditor({ initial, canEdit }: { initial: Template; canEdit: boolean }) {
  const [tpl, setTpl] = useState(initial);
  const [channel, setChannel] = useState(initial.channels[0]?.channel ?? "EMAIL");
  const current = tpl.channels.find((c) => c.channel === channel) ?? tpl.channels[0];
  const [subject, setSubject] = useState(current?.subject ?? "");
  const [body, setBody] = useState(current?.body ?? "");
  const [preview, setPreview] = useState<{ subject?: string; body: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const act = useAction();
  const email = channel === "EMAIL";
  const changed = subject !== (current?.subject ?? "") || body !== (current?.body ?? "");

  function pick(ch: string, from: Template = tpl) {
    const c = from.channels.find((x) => x.channel === ch);
    setChannel(ch);
    setSubject(c?.subject ?? "");
    setBody(c?.body ?? "");
    setPreview(null);
    act.reset();
  }

  return (
    <div className="flex flex-col gap-4">
      <Toast text={toast} onClose={() => setToast(null)} />
      <div role="tablist" aria-label="Channel" className="flex gap-1 border-b border-line">
        {tpl.channels.map((c) => (
          <button
            key={c.channel}
            type="button"
            role="tab"
            aria-selected={c.channel === channel}
            onClick={() => pick(c.channel)}
            className={cn("-mb-px flex h-12 items-center gap-2 border-b-2 px-4 text-label", c.channel === channel ? "border-brand text-brand" : "border-transparent text-ink-2 hover:text-ink")}
          >
            {CHANNEL_LABEL[c.channel] ?? c.channel}
            {c.customised ? <Badge tone="brand">Changed</Badge> : null}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title={email ? "Email" : "Bell message"}>
          {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
          {email ? <TextField label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} error={act.fields.subject} maxLength={300} disabled={!canEdit} /> : null}
          <TextArea label={email ? "Email text" : "Bell text"} value={body} onChange={(e) => setBody(e.target.value)} error={act.fields.body} rows={email ? 10 : 4} maxLength={10000} disabled={!canEdit} />
          <div className="flex flex-col gap-2">
            <span className="text-label text-ink">Placeholders you can use</span>
            <div className="flex flex-wrap gap-2">
              {tpl.placeholders.map((p) => (
                <button key={p} type="button" disabled={!canEdit} onClick={() => setBody(`${body}{{${p}}}`)} className="min-h-10 rounded-full border border-line-strong px-3 font-mono text-body-sm text-ink hover:bg-subtle disabled:cursor-default disabled:hover:bg-transparent">
                  {`{{${p}}}`}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              leadingIcon="visibility"
              loading={act.busy === "preview"}
              onClick={async () => {
                const r = await act.run<{ subject?: string; body: string }>("preview", "POST", `/notifications/templates/${tpl.key}/${channel}/preview`, { subject: email ? subject : null, body });
                if (r.ok) setPreview(r.data);
              }}
            >
              Preview
            </Button>
            {canEdit ? (
              <>
                <Button
                  loading={act.busy === "save"}
                  disabled={!changed}
                  onClick={async () => {
                    const r = await act.run<Template>("save", "PUT", `/notifications/templates/${tpl.key}/${channel}`, { subject: email ? subject : null, body });
                    if (r.ok) {
                      setTpl(r.data);
                      pick(channel, r.data);
                      setToast(`${email ? "Email" : "Bell message"} saved · it is used from the next message`);
                    }
                  }}
                >
                  Save
                </Button>
                {current?.customised ? (
                  <Button variant="ghost" leadingIcon="restart_alt" onClick={() => setResetting(true)}>
                    Reset to default
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
          {current?.customised && current.updatedAt ? <p className="text-body-sm text-ink-2">Changed {lagos(current.updatedAt)}. The platform default stays underneath.</p> : null}
        </Card>
        <Card title="Preview with sample data">
          {preview ? (
            <div className="flex flex-col gap-2 rounded-md border border-line p-4" aria-live="polite">
              {preview.subject ? <p className="text-label-lg text-ink">{preview.subject}</p> : null}
              <p className="text-body whitespace-pre-wrap text-ink">{preview.body}</p>
            </div>
          ) : (
            <p className="text-body text-ink-2">Press Preview to see the message as Adeola would get it, with sample names, tickets and links filled in.</p>
          )}
          <details className="text-body-sm text-ink-2">
            <summary className="cursor-pointer text-brand">The platform default</summary>
            {email && current?.defaultSubject ? <p className="mt-2 font-semibold">{current.defaultSubject}</p> : null}
            <p className="mt-1 whitespace-pre-wrap">{current?.defaultBody}</p>
          </details>
        </Card>
      </div>
      <Dialog
        open={resetting}
        onClose={() => setResetting(false)}
        icon="restart_alt"
        title={`Reset the ${email ? "email" : "bell message"} to the default?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setResetting(false)}>
              Cancel
            </Button>
            <Button
              loading={act.busy === "reset"}
              onClick={async () => {
                const r = await act.run<Template>("reset", "DELETE", `/notifications/templates/${tpl.key}/${channel}`);
                setResetting(false);
                if (r.ok) {
                  setTpl(r.data);
                  pick(channel, r.data);
                  setToast("Back to the default");
                }
              }}
            >
              Reset
            </Button>
          </>
        }
      >
        Your wording is removed and the platform&apos;s default is used again.
      </Dialog>
    </div>
  );
}
