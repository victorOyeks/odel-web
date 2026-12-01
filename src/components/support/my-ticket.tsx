"use client";

import { useState } from "react";
import Link from "next/link";
import { useAction } from "@/lib/use-action";
import { LEVEL_LABEL, RATINGS } from "@/lib/b9";
import type { Attached, Ticket } from "@/lib/types-b9";
import { Toast } from "@/components/b7/client-bits";
import { Card } from "@/components/staff/load-state";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { AttachPicker } from "./attachments";
import { ClockLabel, Conversation, History, TicketFacts, TicketStatusBadge } from "./ticket-bits";

const fixedBy = (t: Ticket) => (t.level === "PROVIDER" ? "The platform team" : t.level === "ODEL_OFFICE" ? "The ODeL office" : "Your centre");

/**
 * H-07 conversation, E-51 a question waiting for her answer, H-08 "Is it fixed?" with H-08b rating, E-52 still not working
 * (reopen), H-06b a closed ticket, E-53 reopen too late. `base` is "/help" (student) or "/staff/help" (staff, SH-03).
 */
export function MyTicket({ initial, base, flash }: { initial: Ticket; base: string; flash?: string }) {
  const [t, setT] = useState(initial);
  const [toast, setToast] = useState<string | null>(flash ?? null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attached[]>([]);
  const [closing, setClosing] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [reason, setReason] = useState("");
  const act = useAction();

  const done = (next: Ticket, fallback: string) => {
    setT(next);
    setToast(next.message ?? fallback);
  };

  return (
    <div className="flex flex-col gap-5">
      <Toast text={toast} onClose={() => setToast(null)} />
      <div className="flex flex-col gap-2">
        <p className="text-label text-ink-2">{t.number}</p>
        <h1 className="text-h2 text-ink">{t.subject}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <TicketStatusBadge t={t} />
          <ClockLabel t={t} />
          {t.who && t.who !== t.statusLabel ? <span className="text-body text-ink-2">{t.who}</span> : null}
        </div>
      </div>

      {t.status === "RESOLVED" ? (
        <Banner
          tone="success"
          title={`${fixedBy(t)} says it is fixed`}
          action={
            <span className="flex flex-wrap gap-3">
              <Button size="sm" onClick={() => setClosing(true)} leadingIcon="check">
                Yes, it is fixed
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setReopening(true)}>
                Still not working
              </Button>
            </span>
          }
        >
          Read their answer below, then tell us. If nobody answers, the ticket closes on its own after 7 days.
        </Banner>
      ) : null}
      {t.status === "WAITING" ? (
        <Banner tone="warning" title="We need your answer" icon="pause_circle">
          Read the question below and reply. The clock is paused until you answer; with no answer, the ticket closes on its own after 7 days.
        </Banner>
      ) : null}
      {t.status === "CLOSED" ? (
        <Banner
          tone="info"
          title={t.who ?? "Closed"}
          action={
            t.can.reopen ? (
              <Button size="sm" variant="secondary" onClick={() => setReopening(true)}>
                Reopen
              </Button>
            ) : (
              <Link href={`${base}/tickets/new`} className="underline-offset-4 hover:underline">
                Raise a new ticket
              </Link>
            )
          }
        >
          {t.rating ? `You rated the help ${t.ratingLabel ?? t.rating}${t.ratingComment ? `: “${t.ratingComment}”` : ""}. ` : ""}
          {t.can.reopen ? "Still a problem? You can reopen it for 7 days after it closed." : `It closed more than 7 days ago. Raise a new ticket and mention ${t.number}.`}
        </Banner>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Conversation t={t} />
          {t.can.reply ? (
            <Card title={t.status === "WAITING" ? "Your answer" : "Reply"}>
              <form
                className="flex flex-col gap-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await act.run<Ticket>("reply", "POST", `/support/my/tickets/${t.id}/messages`, { body: text, attachments: files });
                  if (r.ok) {
                    setText("");
                    setFiles([]);
                    done(r.data, "Reply sent");
                  }
                }}
              >
                {act.error && act.busy === null && !act.fields.body && !reopening && !closing ? <Banner tone="danger" title={act.error.message ?? "Your reply was not sent. Try again."} /> : null}
                <TextArea label="Message" value={text} onChange={(e) => setText(e.target.value)} error={act.fields.body} rows={4} maxLength={5000} />
                <AttachPicker value={files} onChange={setFiles} error={act.fields.attachments} />
                <div>
                  <Button type="submit" leadingIcon="send" loading={act.busy === "reply"}>
                    Send
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}
          {t.can.close && t.status !== "RESOLVED" ? (
            <p className="text-body text-ink-2">
              Sorted it yourself?{" "}
              <button type="button" className="font-semibold text-brand hover:underline" onClick={() => setClosing(true)}>
                Close this ticket
              </button>
            </p>
          ) : null}
        </div>
        <aside className="flex flex-col gap-4">
          <Card title="About this ticket">
            <TicketFacts t={t} />
            {t.status !== "CLOSED" ? <p className="text-body-sm text-ink-2">Each level has 48 hours to answer. If they do not, the ticket moves up on its own and we tell you.</p> : null}
          </Card>
          <Card title="What happened">
            <History t={t} />
          </Card>
        </aside>
      </div>

      <Panel
        open={closing}
        onClose={() => setClosing(false)}
        title="How was the help?"
        description="Optional. It helps the team see what works."
        width="sm"
        busy={act.busy === "close"}
        onSubmit={async () => {
          const r = await act.run<Ticket>("close", "POST", `/support/my/tickets/${t.id}/close`, { rating, comment: comment || null });
          if (r.ok) {
            setClosing(false);
            done(r.data, "Ticket closed · thank you");
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setClosing(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "close"}>
              Close the ticket
            </Button>
          </>
        }
      >
        {act.error && closing ? <Banner tone="danger" title={act.error.message ?? "The ticket was not closed. Try again."} /> : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-label text-ink">Your rating</legend>
          <div className="flex flex-wrap gap-2">
            {RATINGS.map((x) => (
              <button
                key={x.value}
                type="button"
                aria-pressed={rating === x.value}
                onClick={() => setRating(rating === x.value ? null : x.value)}
                className={cn("min-h-12 rounded-full border px-4 text-label md:min-h-10", rating === x.value ? "border-brand bg-brand-subtle text-brand" : "border-line-strong text-ink hover:bg-subtle")}
              >
                {x.label}
              </button>
            ))}
          </div>
        </fieldset>
        <TextArea label="Anything to add? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={500} />
      </Panel>

      <Panel
        open={reopening}
        onClose={() => setReopening(false)}
        title="What is still not working?"
        description={`It goes back to ${t.level === "COORDINATOR" ? "your centre" : `the ${LEVEL_LABEL[t.level]}`} with a new 48 hours.`}
        width="sm"
        busy={act.busy === "reopen"}
        onSubmit={async () => {
          const r = await act.run<Ticket>("reopen", "POST", `/support/my/tickets/${t.id}/reopen`, { body: reason });
          if (r.ok) {
            setReopening(false);
            setReason("");
            done(r.data, "Ticket reopened");
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setReopening(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "reopen"}>
              Reopen
            </Button>
          </>
        }
      >
        {act.error && reopening && !act.fields.body ? (
          <Banner tone="danger" title={act.error.message ?? "The ticket was not reopened. Try again."} action={act.error.error === "reopen_too_late" ? <ButtonLink href={`${base}/tickets/new`} size="sm" variant="secondary">Raise a new ticket</ButtonLink> : undefined} />
        ) : null}
        <TextArea label="Tell us what happens now" value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.body} rows={4} maxLength={5000} placeholder="Updated to 1.4.3. The video starts but has no sound." />
      </Panel>
    </div>
  );
}
