"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Announcement, ProgressRow } from "@/lib/types-b3";
import { useAction } from "@/lib/use-action";
import { AnnouncementCard } from "@/components/learn/announcement";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

type Audience = "ALL" | "INACTIVE" | "STUDENTS";

/** T-05 compose (all students, inactive students T-05b, or chosen students) and the sent list with edit. */
export function Announcements({ offeringId, code, canEdit, me, items, students, initialAudience }: { offeringId: string; code: string; canEdit: boolean; me: string; items: Announcement[]; students: ProgressRow[]; initialAudience: Audience | null }) {
  const router = useRouter();
  const act = useAction();
  const inactive = students.filter((s) => s.status === "INACTIVE");
  const [audience, setAudience] = useState<Audience>(initialAudience ?? "ALL");
  const [title, setTitle] = useState(initialAudience === "INACTIVE" ? `We have not seen you in ${code} for a while` : "");
  const [body, setBody] = useState("");
  const [email, setEmail] = useState(true);
  const [chosen, setChosen] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (s.length < 2 ? students : students.filter((x) => x.fullName.toLowerCase().includes(s) || x.matricNumber.toLowerCase().includes(s))).slice(0, 50);
  }, [q, students]);
  const count = audience === "ALL" ? students.length : audience === "INACTIVE" ? inactive.length : chosen.length;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      {canEdit ? (
        <form
          noValidate
          className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setSent(null);
            const r = await act.run<Announcement & { message?: string }>("send", "POST", `/content/offerings/${offeringId}/announcements`, { title: title.trim(), body: body.trim(), audience, studentIds: audience === "STUDENTS" ? chosen : undefined, email });
            if (r.ok) {
              setSent(r.data.message ?? "Sent");
              setTitle("");
              setBody("");
              setChosen([]);
              router.refresh();
            }
          }}
        >
          <h2 className="text-h4 text-ink">New announcement</h2>
          {sent ? <Banner tone="success" title={sent}>They get it in the bell, as a push where they allowed it{email ? " and by email" : ""}.</Banner> : null}
          {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not sent."} /> : null}
          <fieldset className="flex flex-col gap-1">
            <legend className="pb-1 text-label text-ink">Send to</legend>
            {(
              [
                ["ALL", `All students (${students.length})`],
                ["INACTIVE", `Inactive students (${inactive.length}) · no activity for 14 days`],
                ["STUDENTS", "Students I choose"],
              ] as [Audience, string][]
            ).map(([k, label]) => (
              <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3 md:min-h-10">
                <input type="radio" name="audience" value={k} checked={audience === k} onChange={() => setAudience(k)} className="size-5 accent-[var(--brand)]" />
                <span className="text-body-lg text-ink">{label}</span>
              </label>
            ))}
          </fieldset>
          {audience === "INACTIVE" && inactive.length ? (
            <p className="rounded-md bg-subtle p-3 text-body-sm text-ink-2">
              {inactive.slice(0, 4).map((s) => s.fullName).join(", ")}
              {inactive.length > 4 ? ` and ${inactive.length - 4} more` : ""}
            </p>
          ) : null}
          {audience === "STUDENTS" ? (
            <div className="flex flex-col gap-2">
              <TextField label="Find students" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or matric number" hint={`${chosen.length} chosen`} error={act.fields.studentIds} />
              <ul className="flex max-h-60 flex-col overflow-y-auto rounded-md border border-line">
                {shown.map((s) => (
                  <li key={s.studentId} className="border-b border-line px-3 last:border-0">
                    <Checkbox label={s.fullName} hint={`${s.matricNumber}${s.centre ? ` · ${s.centre.name}` : ""}`} checked={chosen.includes(s.studentId)} onChange={(e) => setChosen(e.target.checked ? [...chosen, s.studentId] : chosen.filter((x) => x !== s.studentId))} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <TextField label="Title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Week 5 slides are up; live class on Thursday" error={act.fields.title} />
          <TextArea label="Message" value={body} maxLength={5000} rows={6} onChange={(e) => setBody(e.target.value)} hint={`${body.length.toLocaleString("en-NG")} / 5,000`} error={act.fields.body} />
          <Checkbox label="Also send by email" hint="Everyone gets the bell and a push where they allowed it." checked={email} onChange={(e) => setEmail(e.target.checked)} />
          <Button type="submit" loading={act.busy === "send"} leadingIcon="send" className="w-fit" disabled={audience !== "ALL" && !count}>
            {count ? `Send to ${count} student${count === 1 ? "" : "s"}` : "Send"}
          </Button>
        </form>
      ) : null}
      <section aria-labelledby="sent" className="flex flex-col gap-3">
        <h2 id="sent" className="text-h4 text-ink">
          Sent ({items.length})
        </h2>
        {items.length ? (
          items.map((a) => (
            <AnnouncementCard
              key={a.id}
              a={a}
              footer={
                canEdit && (a.author.fullName === me || !me) ? (
                  <Button size="sm" variant="ghost" leadingIcon="edit" className="w-fit" onClick={() => setEditing(a)}>
                    Edit
                  </Button>
                ) : null
              }
            />
          ))
        ) : (
          <p className="rounded-lg border border-dashed border-line-strong p-6 text-center text-body text-ink-2">Nothing sent yet. Students see announcements on the course page, in the bell and by email.</p>
        )}
      </section>
      {editing ? <EditAnnouncement a={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); router.refresh(); }} /> : null}
    </div>
  );
}

function EditAnnouncement({ a, onClose, onSaved }: { a: Announcement; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [title, setTitle] = useState(a.title);
  const [body, setBody] = useState(a.body);
  return (
    <Panel
      open
      onClose={onClose}
      width="md"
      title="Edit announcement"
      description="The change is not sent again: the bell item and the course page show the new text."
      busy={act.busy !== null}
      onSubmit={async () => {
        const r = await act.run("save", "PUT", `/content/announcements/${a.id}`, { title: title.trim(), body: body.trim() });
        if (r.ok) onSaved();
      }}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            Save
          </Button>
        </>
      }
    >
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
      <TextField label="Title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} error={act.fields.title} autoFocus />
      <TextArea label="Message" value={body} maxLength={5000} rows={8} onChange={(e) => setBody(e.target.value)} error={act.fields.body} />
    </Panel>
  );
}
