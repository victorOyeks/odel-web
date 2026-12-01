"use client";

import { useState } from "react";
import { useAction } from "@/lib/use-action";
import type { Attached, Category, Ticket } from "@/lib/types-b9";
import { Toast } from "@/components/b7/client-bits";
import { Card } from "@/components/staff/load-state";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { AttachPicker } from "./attachments";
import { ClockLabel, Conversation, History, TicketFacts, TicketStatusBadge } from "./ticket-bits";

type Mode = "reply" | "note" | "ask";
type Dialog = "escalate" | "sendBack" | "resolve" | null;

const where = (t: Ticket) => (t.level === "PROVIDER" ? "the platform team" : t.level === "ODEL_OFFICE" ? "the ODeL office" : "the centre");

/**
 * TQ-02 / TQ-04 / TQ-06 one ticket for staff: the conversation with staff-only notes, then reply, note or ask a question
 * (the clock pauses), move up, send back, mark fixed, assign and change the category. The `can` flags decide every button.
 * `api` is "/support/tickets" (university) or "/support/platform/tickets" (console).
 */
export function StaffTicket({ initial, api, categories, people, meId }: { initial: Ticket; api: string; categories: Category[]; people: { id: string; name: string }[]; meId?: string }) {
  const [t, setT] = useState(initial);
  const [toast, setToast] = useState<string | null>(null);
  const can = t.can;
  const modes: { key: Mode; label: string }[] = [
    ...(can.reply ? [{ key: "reply" as Mode, label: `Reply to ${t.raisedBy?.name?.split(" ")[0] ?? "the person"}` }] : []),
    ...(can.note ? [{ key: "note" as Mode, label: "Staff-only note" }] : []),
    ...(can.ask ? [{ key: "ask" as Mode, label: "Ask a question" }] : []),
  ];
  const [chosen, setMode] = useState<Mode>(modes[0]?.key ?? "note");
  // after an action the choices can change (moved up: only a note is left)
  const mode: Mode = modes.some((m) => m.key === chosen) ? chosen : (modes[0]?.key ?? "note");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attached[]>([]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [note, setNote] = useState("");
  const [tellRaiser, setTellRaiser] = useState(true);
  const act = useAction();
  const attachmentBase = api === "/support/platform/tickets" ? "/support/platform/attachments" : "/support/attachments";

  const apply = (next: Ticket, fallback: string) => {
    setT(next);
    setToast(next.message ?? fallback);
    setDialog(null);
    setNote("");
  };
  const lastSentBack = t.status !== "CLOSED" && t.statusLabel === "Sent back" ? [...t.history].reverse().find((h) => h.action === "SENT_BACK") : undefined;
  const people2 = meId && !people.some((p) => p.id === meId) ? [{ id: meId, name: "Me" }, ...people] : people;

  async function send() {
    const r = await act.run<Ticket>("send", "POST", `${api}/${t.id}/messages`, { body: text, internal: mode === "note", askRaiser: mode === "ask", attachments: files });
    if (r.ok) {
      setText("");
      setFiles([]);
      apply(r.data, mode === "note" ? "Note added" : "Reply sent");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Toast text={toast} onClose={() => setToast(null)} />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-label text-ink-2">
            {t.number} · {t.levelLabel ?? t.level}
          </p>
          <h1 className="text-h2 text-ink">{t.subject}</h1>
          <div className="flex flex-wrap items-center gap-3">
            <TicketStatusBadge t={t} />
            <ClockLabel t={t} />
            {t.who && t.who !== t.statusLabel ? <span className="text-body text-ink-2">{t.who}</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          {can.resolve ? (
            <Button leadingIcon="task_alt" onClick={() => { act.reset(); setDialog("resolve"); }}>
              Mark fixed
            </Button>
          ) : null}
          {can.escalate ? (
            <Button variant="secondary" leadingIcon="arrow_upward" onClick={() => { act.reset(); setDialog("escalate"); }}>
              Move up
            </Button>
          ) : null}
          {can.sendBack ? (
            <Button variant="secondary" leadingIcon="arrow_downward" onClick={() => { act.reset(); setDialog("sendBack"); }}>
              Send back
            </Button>
          ) : null}
        </div>
      </div>

      {lastSentBack ? (
        <Banner tone="warning" title={`${lastSentBack.label}${lastSentBack.by ? ` by ${lastSentBack.by}` : ""}`}>
          {lastSentBack.note ? `“${lastSentBack.note}”` : "Read the notes below for what to do next."}
        </Banner>
      ) : null}
      {!can.reply && t.status !== "CLOSED" ? (
        <Banner tone="info" title={`This ticket is with ${where(t)} now`}>
          {can.note ? "You can still add what you know as a staff-only note." : "You can read it but not change it."}
        </Banner>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Conversation t={t} attachmentBase={attachmentBase} />
          {modes.length ? (
            <Card>
              <div role="radiogroup" aria-label="What to write" className="flex flex-wrap gap-2">
                {modes.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    role="radio"
                    aria-checked={mode === m.key}
                    onClick={() => setMode(m.key)}
                    className={cn("min-h-12 rounded-full border px-4 text-label md:min-h-9", mode === m.key ? "border-brand bg-brand-subtle text-brand" : "border-line-strong text-ink hover:bg-subtle")}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                {act.error && !dialog && !act.fields.body ? <Banner tone="danger" title={act.error.message ?? "That did not go through. Try again."} /> : null}
                <TextArea
                  label={mode === "note" ? "Note (only staff see it)" : mode === "ask" ? "Your question" : "Your reply"}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  error={!dialog ? act.fields.body : undefined}
                  rows={4}
                  maxLength={5000}
                  hint={mode === "ask" ? "The 48-hour clock pauses until they answer. With no answer in 7 days the ticket closes on its own." : mode === "note" ? "The person who raised the ticket never sees notes." : undefined}
                />
                {mode !== "note" ? <AttachPicker value={files} onChange={setFiles} /> : null}
                <div>
                  <Button type="submit" leadingIcon={mode === "note" ? "edit_note" : "send"} loading={act.busy === "send"}>
                    {mode === "note" ? "Add note" : mode === "ask" ? "Send question" : "Send reply"}
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}
        </div>
        <aside className="flex flex-col gap-4">
          <Card title="Ticket">
            <TicketFacts t={t} showRaiser />
            {can.changeCategory ? (
              <SelectField
                label="Category"
                value={t.category}
                onChange={async (e) => {
                  const r = await act.run<Ticket>("category", "PUT", `${api}/${t.id}/category`, { category: e.target.value });
                  if (r.ok) apply(r.data, "Category changed");
                }}
              >
                {categories.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </SelectField>
            ) : null}
            {can.assign ? (
              <SelectField
                label="Assigned to"
                value={t.assignedTo?.id ?? ""}
                onChange={async (e) => {
                  const r = await act.run<Ticket>("assign", "PUT", `${api}/${t.id}/assignee`, { userId: e.target.value || null });
                  if (r.ok) apply(r.data, "Assignment saved");
                }}
              >
                <option value="">Nobody yet</option>
                {t.assignedTo && !people2.some((p) => p.id === t.assignedTo!.id) ? <option value={t.assignedTo.id}>{t.assignedTo.name}</option> : null}
                {people2.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </SelectField>
            ) : (
              <div className="flex flex-col gap-0.5">
                <span className="text-label-sm text-ink-2">Assigned to</span>
                <span className="text-body text-ink">{t.assignedTo?.name ?? "Nobody yet"}</span>
              </div>
            )}
            {t.rating ? <p className="text-body text-ink-2">Rated {t.ratingLabel ?? t.rating}{t.ratingComment ? `: “${t.ratingComment}”` : ""}</p> : null}
          </Card>
          <Card title="History">
            <History t={t} />
          </Card>
        </aside>
      </div>

      <Panel
        open={dialog === "escalate"}
        onClose={() => setDialog(null)}
        title={t.level === "COORDINATOR" ? "Move up to the ODeL office" : "Move up to the platform team"}
        description={`They get a new 48 hours. ${t.raisedBy?.name?.split(" ")[0] ?? "The person"} is told where the ticket is.`}
        width="sm"
        busy={act.busy === "escalate"}
        onSubmit={async () => {
          const r = await act.run<Ticket>("escalate", "POST", `${api}/${t.id}/escalate`, { note: note || null });
          if (r.ok) apply(r.data, "Moved up");
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "escalate"}>
              Move up
            </Button>
          </>
        }
      >
        {act.error && dialog === "escalate" && !act.fields.note ? <Banner tone="danger" title={act.error.message ?? "It was not moved. Try again."} /> : null}
        <TextArea label="What you have tried (kept as a staff-only note)" value={note} onChange={(e) => setNote(e.target.value)} error={act.fields.note} rows={4} maxLength={2000} />
      </Panel>

      <Panel
        open={dialog === "sendBack"}
        onClose={() => setDialog(null)}
        title={t.level === "PROVIDER" ? "Send back to the ODeL office" : `Send back to ${t.centre?.name ?? "the centre"}`}
        description="They get the ticket again with your note and a new 48 hours."
        width="sm"
        busy={act.busy === "sendBack"}
        onSubmit={async () => {
          const r = await act.run<Ticket>("sendBack", "POST", `${api}/${t.id}/send-back`, { note, tellRaiser });
          if (r.ok) apply(r.data, "Sent back");
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "sendBack"}>
              Send back
            </Button>
          </>
        }
      >
        {act.error && dialog === "sendBack" && !act.fields.note ? <Banner tone="danger" title={act.error.message ?? "It was not sent back. Try again."} /> : null}
        <TextArea label="What they should do" value={note} onChange={(e) => setNote(e.target.value)} error={act.fields.note} rows={4} maxLength={2000} required />
        <Checkbox label={`Tell ${t.raisedBy?.name?.split(" ")[0] ?? "the person"} where the ticket is`} checked={tellRaiser} onChange={(e) => setTellRaiser(e.target.checked)} />
      </Panel>

      <Panel
        open={dialog === "resolve"}
        onClose={() => setDialog(null)}
        title="Mark fixed"
        description={`${t.raisedBy?.name?.split(" ")[0] ?? "The person"} reads your answer and is asked “Is it working now?”. They can reopen it for 7 days.`}
        width="md"
        busy={act.busy === "resolve"}
        onSubmit={async () => {
          const r = await act.run<Ticket>("resolve", "POST", `${api}/${t.id}/resolve`, { body: note });
          if (r.ok) apply(r.data, "Marked fixed");
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button type="submit" leadingIcon="task_alt" loading={act.busy === "resolve"}>
              Mark fixed
            </Button>
          </>
        }
      >
        {act.error && dialog === "resolve" && !act.fields.body ? <Banner tone="danger" title={act.error.message ?? "It was not marked fixed. Try again."} /> : null}
        <TextArea label="Your answer" value={note} onChange={(e) => setNote(e.target.value)} error={dialog === "resolve" ? act.fields.body : undefined} rows={6} maxLength={5000} placeholder="Found it: …" required />
      </Panel>
    </div>
  );
}
