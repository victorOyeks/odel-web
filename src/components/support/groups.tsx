"use client";

import { useState } from "react";
import Link from "next/link";
import { useAction } from "@/lib/use-action";
import type { CentreMessage } from "@/lib/types-b7";
import type { GroupMember } from "@/lib/types-b9";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

type To = "INACTIVE" | "ALL" | "SELECTED";

/**
 * FG-01b / FG-02 a facilitator group's students with tick boxes, and FG-03 the one-click message: to the inactive
 * students, the whole group, or the ticked ones. Sent by email and in the bell (the same composer as the coordinator's).
 */
export function GroupMembers({ items, courseId, centreId, groupLabel, inactiveCount, allCount, activityAvailable, canWrite }: { items: GroupMember[]; courseId: string; centreId: string; groupLabel: string; inactiveCount?: number; allCount: number; activityAvailable: boolean; canWrite: boolean }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [to, setTo] = useState<To | null>(null);
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [sent, setSent] = useState<(CentreMessage & { groupMessageId?: string }) | null>(null);
  const act = useAction();
  const count = to === "INACTIVE" ? (inactiveCount ?? 0) : to === "SELECTED" ? picked.length : allCount;
  const audience = to === "INACTIVE" ? `${inactiveCount} inactive students in ${groupLabel}` : to === "SELECTED" ? `${picked.length} selected student${picked.length === 1 ? "" : "s"}` : `Everyone in ${groupLabel} (${allCount})`;
  const allTicked = items.length > 0 && items.every((m) => picked.includes(m.studentId));

  function start(kind: To) {
    act.reset();
    setTo(kind);
    if (!subject) setSubject(kind === "INACTIVE" ? `We miss you in ${groupLabel.split(" · ")[0]}` : `${groupLabel.split(" · ")[0]}: a note from your facilitator`);
  }

  return (
    <div className="flex flex-col gap-3">
      {canWrite ? (
        <div className="flex flex-wrap items-center gap-3">
          {activityAvailable && inactiveCount ? (
            <Button leadingIcon="mail" onClick={() => start("INACTIVE")}>
              Message the {inactiveCount} inactive
            </Button>
          ) : null}
          <Button variant="secondary" leadingIcon="groups" onClick={() => start("ALL")}>
            Message the group
          </Button>
          {picked.length ? (
            <Button variant="secondary" leadingIcon="mail" onClick={() => start("SELECTED")}>
              Message {picked.length} selected
            </Button>
          ) : null}
          {sent ? (
            <span role="status" className="inline-flex flex-wrap items-center gap-2 text-body-sm text-success-ink">
              <Icon name="check_circle" size={16} /> {sent.message ?? "Message sent"} ·{" "}
              <Link href={`/staff/groups/messages/${sent.groupMessageId ?? sent.id}`} className="font-semibold text-brand hover:underline">
                See delivery
              </Link>
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[560px] text-left text-body">
          <caption className="sr-only">Students in {groupLabel}</caption>
          <thead className="border-b border-line bg-subtle text-label text-ink-2">
            <tr>
              {canWrite ? (
                <th className="w-12 p-3">
                  <input type="checkbox" aria-label="Tick every student on this page" className="size-5 accent-[var(--brand)]" checked={allTicked} onChange={(e) => setPicked(e.target.checked ? items.map((m) => m.studentId) : [])} />
                </th>
              ) : null}
              <th className="p-3">Student</th>
              <th className="p-3">Matric number</th>
              <th className="p-3">Last active</th>
              <th className="p-3">Activity</th>
            </tr>
          </thead>
          <tbody>
            {items.map((m) => (
              <tr key={m.studentId} className="border-b border-line last:border-0">
                {canWrite ? (
                  <td className="p-3">
                    <input type="checkbox" aria-label={`Tick ${m.fullName}`} className="size-5 accent-[var(--brand)]" checked={picked.includes(m.studentId)} onChange={(e) => setPicked(e.target.checked ? [...picked, m.studentId] : picked.filter((x) => x !== m.studentId))} />
                  </td>
                ) : null}
                <td className="p-3 font-semibold text-ink">{m.fullName}</td>
                <td className="p-3 text-ink-2">{m.matricNumber ?? "—"}</td>
                <td className="p-3 text-ink-2">{m.lastActiveLabel ?? "Not known yet"}</td>
                <td className="p-3">{m.inactive == null ? <span className="text-ink-3">—</span> : m.inactive ? <Badge tone="danger">{`Inactive ${m.daysInactive ?? 14}+ days`}</Badge> : <Badge tone="success">Active</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {picked.length ? <p className="text-body-sm text-ink-2">{picked.length} selected</p> : null}

      <Panel
        open={!!to}
        onClose={() => setTo(null)}
        variant="sheet"
        title={`Message ${count} student${count === 1 ? "" : "s"}`}
        description={
          <span className="flex flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-brand-subtle px-3 py-1 text-label text-brand">
              <Icon name="groups" size={16} /> To: {audience}
            </span>
            <span>Sent by email and in the portal&apos;s bell, signed with your name as facilitator. It also shows in the centre&apos;s messages.</span>
          </span>
        }
        busy={act.busy === "send"}
        onSubmit={async () => {
          const r = await act.run<CentreMessage & { groupMessageId?: string }>("send", "POST", `/support/groups/${courseId}/centres/${centreId}/messages`, { to, studentIds: to === "SELECTED" ? picked : [], subject, body: text });
          if (r.ok) {
            setSent(r.data);
            setTo(null);
            setText("");
            setPicked([]);
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setTo(null)}>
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
        <TextArea label="Message" value={text} onChange={(e) => setText(e.target.value)} error={act.fields.body} rows={8} maxLength={5000} required hint="Say what they missed and what to do next. Your name and role are added at the end." />
      </Panel>
    </div>
  );
}
