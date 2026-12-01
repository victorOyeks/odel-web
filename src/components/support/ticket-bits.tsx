"use client";

import type { Ticket, TicketRow } from "@/lib/types-b9";
import { STATUS_TONE, lagos, statusText } from "@/lib/b9";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { AttachmentLinks } from "./attachments";

/** The status chip. */
export function TicketStatusBadge({ t }: { t: Pick<TicketRow, "status" | "statusLabel"> }) {
  return <Badge tone={STATUS_TONE[t.status] ?? "neutral"}>{statusText(t)}</Badge>;
}

/** "41 h left", "Overdue 1 h" or "Paused · waiting for the student", coloured when it matters. */
export function ClockLabel({ t }: { t: Pick<TicketRow, "clock" | "status"> }) {
  const c = t.clock;
  if (!c?.label || t.status === "CLOSED" || t.status === "RESOLVED") return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-body-sm", c.overdue ? "font-semibold text-danger" : c.paused ? "text-warning-ink" : c.hoursLeft != null && c.hoursLeft <= 6 ? "text-warning-ink" : "text-ink-2")}>
      <Icon name={c.paused ? "pause_circle" : "timer"} size={16} />
      {c.label}
    </span>
  );
}

/** The conversation: messages, and staff-only notes on a yellow card. */
export function Conversation({ t, attachmentBase }: { t: Ticket; attachmentBase?: string }) {
  return (
    <ol aria-label="Conversation" className="flex flex-col gap-3">
      {t.messages.map((m) => {
        const note = m.kind === "NOTE";
        return (
          <li key={m.id} className={cn("flex flex-col gap-2 rounded-lg border p-4", note ? "border-warning bg-warning-subtle" : m.mine ? "border-brand-subtle bg-brand-subtle" : "border-line bg-surface")}>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-label text-ink">
                {m.author?.name ?? "Someone"}
                {m.mine ? " (you)" : ""}
              </span>
              {m.author?.role ? <span className="text-body-sm text-ink-2">{m.author.role}</span> : null}
              <span className="ml-auto text-body-sm text-ink-2">{m.atLabel ?? lagos(m.at)}</span>
            </div>
            {note ? (
              <span className="inline-flex w-fit items-center gap-1 text-label-sm text-warning-ink">
                <Icon name="lock" size={16} /> Staff-only note · the person who raised it does not see this
              </span>
            ) : null}
            <p className="text-body whitespace-pre-wrap text-ink">{m.body}</p>
            <AttachmentLinks items={m.attachments ?? []} base={attachmentBase} />
          </li>
        );
      })}
    </ol>
  );
}

/** What happened to the ticket: raised, moved up, sent back, fixed, closed. */
export function History({ t }: { t: Ticket }) {
  if (!t.history.length) return null;
  return (
    <ol aria-label="History" className="flex flex-col gap-3 border-l-2 border-line pl-4">
      {t.history.map((h, i) => (
        <li key={`${h.action}-${i}`} className="flex flex-col gap-0.5">
          <span className="text-label text-ink">{h.label}</span>
          <span className="text-body-sm text-ink-2">{[h.by, h.atLabel ?? lagos(h.at)].filter(Boolean).join(" · ")}</span>
          {h.note ? <span className="text-body-sm whitespace-pre-wrap text-ink-2">“{h.note}”</span> : null}
        </li>
      ))}
    </ol>
  );
}

/** Facts beside the conversation. */
export function TicketFacts({ t, showRaiser }: { t: Ticket; showRaiser?: boolean }) {
  const rows: { label: string; value: string }[] = [
    ...(showRaiser && t.raisedBy ? [{ label: "Raised by", value: [t.raisedBy.name, t.raisedBy.matricNumber ?? t.raisedBy.role].filter(Boolean).join(" · ") }] : []),
    ...(t.university && showRaiser ? [{ label: "University", value: t.university.name }] : []),
    ...(t.centre ? [{ label: "Centre", value: t.centre.name }] : []),
    { label: "About", value: t.categoryLabel ?? t.category },
    ...(t.course ? [{ label: "Course", value: t.course.code }] : []),
    { label: "Raised", value: t.createdLabel ?? lagos(t.createdAt) },
  ];
  return (
    <dl className="flex flex-col gap-3">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-col gap-0.5">
          <dt className="text-label-sm text-ink-2">{r.label}</dt>
          <dd className="text-body text-ink">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
