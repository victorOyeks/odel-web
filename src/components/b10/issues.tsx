"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import { ISSUE_TYPES } from "@/lib/b10";
import type { IssueDetail } from "@/lib/types-b10";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { Toast } from "@/components/b7/client-bits";

/** CT-04 log an issue at a centre (power, internet, equipment, security). With "affects exams" the exams unit is told. */
export function LogIssue({ centre, rooms }: { centre: { id: string; name: string }; rooms: { id: string; name: string }[] }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const init = () => ({ type: "POWER", title: "", description: "", roomId: "", affectsExams: false });
  const [f, setF] = useState(init);
  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => setF((x) => ({ ...x, [k]: v }));
  return (
    <>
      <Button leadingIcon="add" onClick={() => { act.reset(); setF(init()); setOpen(true); }}>
        Log an issue
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        variant="sheet"
        title={`Log an issue at ${centre.name}`}
        description="Write what is wrong. You can add updates as it is fixed."
        busy={!!act.busy}
        onSubmit={async () => {
          const r = await act.run<IssueDetail>("log", "POST", `/centre/centres/${centre.id}/issues`, { type: f.type, title: f.title, description: f.description, roomId: f.roomId || null, affectsExams: f.affectsExams });
          if (r.ok) router.push(`/staff/issues/${r.data.issue.id}?logged=1`);
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "log"}>
              Log the issue
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
        <SelectField label="Kind" value={f.type} onChange={(e) => set("type", e.target.value)} error={act.fields.type}>
          {ISSUE_TYPES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </SelectField>
        <TextField label="Title" placeholder="Generator down since morning" value={f.title} onChange={(e) => set("title", e.target.value)} error={act.fields.title} />
        <TextArea label="What is happening (optional)" rows={4} value={f.description} onChange={(e) => set("description", e.target.value)} />
        <SelectField label="Room (optional)" value={f.roomId} onChange={(e) => set("roomId", e.target.value)} error={act.fields.roomId}>
          <option value="">The whole centre</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </SelectField>
        <Checkbox label="It affects an exam room in the next 7 days" hint="The exams unit and the ODeL office are told by email and in-app." checked={f.affectsExams} onChange={(e) => set("affectsExams", e.target.checked)} />
      </Panel>
    </>
  );
}

/** CT-03c add an update: a note, and the status (open, assigned to someone named, resolved, or reopened). */
export function UpdateIssue({ d }: { d: IssueDetail }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const init = () => ({ status: d.issue.status, assignedTo: d.issue.assignedTo ?? "", note: "" });
  const [f, setF] = useState(init);
  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => setF((x) => ({ ...x, [k]: v }));
  const resolved = d.issue.status === "RESOLVED";
  return (
    <>
      <Toast text={toast} onClose={() => setToast(null)} />
      <Button leadingIcon="edit_note" onClick={() => { act.reset(); setF(init()); setOpen(true); }}>
        Add an update
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title="Add an update"
        description={d.issue.title}
        busy={!!act.busy}
        onSubmit={async () => {
          const r = await act.run<IssueDetail>("save", "POST", `/centre/issues/${d.issue.id}/updates`, { note: f.note, status: f.status, assignedTo: f.status === "ASSIGNED" ? f.assignedTo : null });
          if (r.ok) {
            setOpen(false);
            setToast(`Update posted · ${r.data.issue.statusLabel}`);
            router.refresh();
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "save"}>
              Post update
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
        <SelectField label="Status" value={f.status} onChange={(e) => set("status", e.target.value as typeof f.status)} error={act.fields.status}>
          <option value="OPEN">{resolved ? "Reopen it" : "Open"}</option>
          {!resolved ? <option value="ASSIGNED">Assigned to someone</option> : null}
          <option value="RESOLVED">Resolved</option>
        </SelectField>
        {f.status === "ASSIGNED" ? <TextField label="Who is fixing it" placeholder="Mr Tunde (electrician)" value={f.assignedTo} onChange={(e) => set("assignedTo", e.target.value)} error={act.fields.assignedTo} /> : null}
        <TextArea label="What has changed" rows={4} value={f.note} onChange={(e) => set("note", e.target.value)} error={act.fields.note} />
      </Panel>
    </>
  );
}
