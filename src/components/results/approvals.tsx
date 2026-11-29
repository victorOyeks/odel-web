"use client";

// RS-08b approve one course · RS-09e / RS-12 / RS-13 approve a department or faculty (with a confirm) · RS-10 / RS-12b / RS-13b
// return with a comment (always to the lecturer) · RS-17 / RS-17b Senate's decision with the minute reference · RS-17c changes noted.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { BulkApproved } from "@/lib/types-b6";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

/** Approve every sheet at my step in a department or faculty, after a confirm that says what locks and where it goes. */
export function BulkApprove({ semesterId, departmentId, facultyId, label, count, next, students }: { semesterId: string; departmentId?: string; facultyId?: string; label: string; count: number; next: string; students: number }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  return (
    <>
      <Button size="sm" leadingIcon="task_alt" onClick={() => { setSure(false); act.reset(); setOpen(true); }}>
        {`Approve ${label}`}
      </Button>
      {done ? <Banner tone="success" title={done} /> : null}
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        width="sm"
        title={`Approve ${label}?`}
        description={`${count} course sheet${count === 1 ? "" : "s"} · ${students.toLocaleString("en-NG")} students go to ${next}.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={act.busy === "a"}
              disabled={!sure}
              onClick={async () => {
                const r = await act.run<BulkApproved>("a", "POST", "/results/approvals/approve", { semesterId, departmentId: departmentId ?? null, facultyId: facultyId ?? null, confirm: true });
                if (r.ok) {
                  setOpen(false);
                  setDone(r.data.notYetHere ? `${r.data.message} · ${r.data.notYetHere} not here yet` : r.data.message);
                  router.refresh();
                }
              }}
            >
              Approve
            </Button>
          </>
        }
      >
        <p className="text-body text-ink-2">The sheets lock at your step. A score can change after this only through a change request (the lecturer asks, the HOD approves, the ODeL director signs off).</p>
        <Checkbox label="I have looked at the sheets and the flags" checked={sure} onChange={(e) => setSure(e.target.checked)} />
        {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      </Panel>
    </>
  );
}

/** Return one or more sheets at my step to their lecturers with a comment. */
export function ReturnSheets({ sheets, buttonLabel = "Return…", single }: { sheets: { id: string; code: string; lecturer?: string }[]; buttonLabel?: string; single?: boolean }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string[]>(sheets.length === 1 ? [sheets[0].id] : []);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const one = sheets.length === 1 ? sheets[0] : null;
  return (
    <>
      <Button size="sm" variant="secondary" leadingIcon="undo" onClick={() => { act.reset(); setOpen(true); }}>
        {buttonLabel}
      </Button>
      {done ? <Banner tone="success" title={done} /> : null}
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        width="md"
        title={one ? `Return ${one.code} to ${one.lecturer ?? "the lecturer"}?` : "Return course sheets"}
        description="A return always goes to the lecturer. She fixes the sheet and answers you; it then climbs again from the HOD, and every approver sees the corrected sheet."
        onSubmit={async () => {
          if (!pick.length) {
            act.setFields({ sheets: "Choose at least one course sheet." });
            return;
          }
          const r = single
            ? await act.run("r", "POST", `/results/sheets/${pick[0]}/return`, { comment: comment.trim() })
            : await act.run<{ message: string }>("r", "POST", "/results/approvals/return", { sheetIds: pick, comment: comment.trim() });
          if (r.ok) {
            setOpen(false);
            setComment("");
            setDone(single ? `Returned to ${one?.lecturer ?? "the lecturer"}` : (r.data as { message: string }).message);
            router.refresh();
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={act.busy === "r"}>
              {one ? `Return ${one.code}` : `Return ${pick.length || ""} sheet${pick.length === 1 ? "" : "s"}`.replace("  ", " ")}
            </Button>
          </>
        }
      >
        {one ? null : (
          <fieldset className="flex flex-col gap-1">
            <legend className="text-label text-ink">Which course sheets?</legend>
            {sheets.map((s) => (
              <Checkbox key={s.id} label={`${s.code}${s.lecturer ? ` · ${s.lecturer}` : ""}`} checked={pick.includes(s.id)} onChange={(e) => setPick((xs) => (e.target.checked ? [...xs, s.id] : xs.filter((x) => x !== s.id)))} />
            ))}
            {act.fields.sheets ? <p className="text-body-sm text-danger">{act.fields.sheets}</p> : null}
          </fieldset>
        )}
        <TextArea label="What needs fixing? (the lecturer must answer this)" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} error={act.fields.comment} hint={`${comment.length} / 1,000`} />
        {act.error && !act.fields.comment && !act.fields.sheets ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      </Panel>
    </>
  );
}

/** RS-08b approve one course at my step. */
export function ApproveSheet({ sheetId, code, next }: { sheetId: string; code: string; next: string }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" leadingIcon="task_alt" onClick={() => { act.reset(); setOpen(true); }}>
        {`Approve ${code}`}
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        width="sm"
        title={`Approve ${code}?`}
        description={`It goes to ${next} and locks at your step. Later changes need a change request.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={act.busy === "a"}
              onClick={async () => {
                const r = await act.run("a", "POST", `/results/sheets/${sheetId}/approve`, { comment: null });
                if (r.ok) {
                  setOpen(false);
                  router.refresh();
                }
              }}
            >
              Approve
            </Button>
          </>
        }
      >
        {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      </Panel>
    </>
  );
}

/** RS-17 / RS-17b record Senate's decision: approved (all sheets or some) or not approved (what Senate asked for). */
export function SenateDecision({ semesterId, sheets, today }: { semesterId: string; sheets: { id: string; code: string; title: string; lecturer?: string }[]; today: string }) {
  const router = useRouter();
  const act = useAction();
  const [decision, setDecision] = useState<"APPROVED" | "NOT_APPROVED">("APPROVED");
  const [scope, setScope] = useState<"ALL" | "SOME">("ALL");
  const [pick, setPick] = useState<string[]>([]);
  const [ref, setRef] = useState("");
  const [on, setOn] = useState(today);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState<string | null>(null);
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (scope === "SOME" && !pick.length) {
          act.setFields({ sheetIds: "Choose the course sheets Senate decided on." });
          return;
        }
        const r = await act.run<{ sheets: number }>("s", "POST", "/results/senate/decisions", {
          semesterId,
          decision,
          minuteRef: ref.trim(),
          meetingOn: on,
          comment: comment.trim() || null,
          sheetIds: scope === "SOME" ? pick : null,
        });
        if (r.ok) {
          setDone(decision === "APPROVED" ? `Senate approval recorded · ${r.data.sheets} course sheet${r.data.sheets === 1 ? "" : "s"} ready to publish` : `Recorded · ${r.data.sheets} course sheet${r.data.sheets === 1 ? "" : "s"} returned to the lecturers with Senate's comment`);
          setRef("");
          setComment("");
          setPick([]);
          router.refresh();
        }
      }}
    >
      {done ? <Banner tone="success" title={done} /> : null}
      <fieldset className="flex flex-col gap-1">
        <legend className="text-label text-ink">What did Senate decide?</legend>
        {(
          [
            ["APPROVED", "Approved", "The sheets are approved and ready for the ODeL director to publish."],
            ["NOT_APPROVED", "Not approved", "The sheets go back to their lecturers with what Senate asked for. They climb again from the HOD."],
          ] as const
        ).map(([v, l, h]) => (
          <label key={v} className="flex min-h-12 cursor-pointer items-start gap-3 py-2">
            <input type="radio" name="decision" className="mt-1 size-5 accent-[var(--brand)]" checked={decision === v} onChange={() => setDecision(v)} />
            <span className="flex flex-col">
              <span className="text-body-lg text-ink">{l}</span>
              <span className="text-body-sm text-ink-2">{h}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-label text-ink">Which course sheets?</legend>
        {(
          [
            ["ALL", `All ${sheets.length} waiting`],
            ["SOME", "Some of them"],
          ] as const
        ).map(([v, l]) => (
          <label key={v} className="flex min-h-12 cursor-pointer items-center gap-3 py-1 md:min-h-9">
            <input type="radio" name="scope" className="size-5 accent-[var(--brand)]" checked={scope === v} onChange={() => setScope(v)} />
            <span className="text-body-lg text-ink">{l}</span>
          </label>
        ))}
        {scope === "SOME" ? (
          <div className="grid gap-x-4 sm:grid-cols-2">
            {sheets.map((s) => (
              <Checkbox key={s.id} label={`${s.code} · ${s.title}`} checked={pick.includes(s.id)} onChange={(e) => setPick((xs) => (e.target.checked ? [...xs, s.id] : xs.filter((x) => x !== s.id)))} />
            ))}
          </div>
        ) : null}
        {act.fields.sheetIds ? <p className="text-body-sm text-danger">{act.fields.sheetIds}</p> : null}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Senate minute reference" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. SEN/2027/04/12" error={act.fields.minuteRef} autoComplete="off" />
        <TextField label="Date of the Senate meeting" type="date" value={on} max={today} onChange={(e) => setOn(e.target.value)} error={act.fields.meetingOn} />
      </div>
      {decision === "NOT_APPROVED" ? (
        <TextArea label="What Senate asked for" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} error={act.fields.comment} hint="The lecturers see this as the reason for the return." />
      ) : null}
      {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      <div>
        <Button type="submit" loading={act.busy === "s"} variant={decision === "APPROVED" ? "primary" : "danger"}>
          {decision === "APPROVED" ? "Record Senate approval" : "Record and return to the lecturers"}
        </Button>
      </div>
    </form>
  );
}

/** RS-17c Senate noted the changes made after publishing. */
export function NoteChanges({ ids }: { ids: string[] }) {
  const router = useRouter();
  const act = useAction();
  const [ref, setRef] = useState("");
  const [done, setDone] = useState<string | null>(null);
  return (
    <form
      noValidate
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await act.run<{ noted: number }>("n", "POST", "/results/senate/changes/note", { ids, minuteRef: ref.trim() });
        if (r.ok) {
          setDone(`${r.data.noted} change${r.data.noted === 1 ? "" : "s"} noted by Senate`);
          router.refresh();
        }
      }}
    >
      <TextField label="Senate minute reference" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. SEN/2027/07/03" error={act.fields.minuteRef} className="sm:max-w-xs" autoComplete="off" />
      <Button type="submit" loading={act.busy === "n"}>
        {`Record that Senate noted ${ids.length === 1 ? "it" : `all ${ids.length}`}`}
      </Button>
      {done ? <Banner tone="success" title={done} /> : null}
      {act.error && !act.fields.minuteRef ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
    </form>
  );
}
