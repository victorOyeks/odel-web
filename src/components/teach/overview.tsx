"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import type { CopyResult, CopySource, Offering } from "@/lib/types-b3";
import { useAction } from "@/lib/use-action";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox, SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

/** T-06 Copy last session's course (only into an empty course), then T-06b "Course copied". */
export function CopyCourse({ o }: { o: Offering }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [sources, setSources] = useState<CopySource[] | null>(null);
  const [from, setFrom] = useState("");
  const [done, setDone] = useState<CopyResult | null>(null);
  useEffect(() => {
    if (!open) return;
    act.reset();
    api<{ items: CopySource[] }>("GET", `/content/offerings/${o.id}/copy-sources`).then((r) => {
      const items = r.ok ? r.data.items : [];
      setSources(items);
      setFrom(items[0]?.offeringId ?? "");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const src = sources?.find((s) => s.offeringId === from);
  return (
    <>
      {done ? (
        <Banner tone="success" title={done.message}>
          {done.items} items copied. Every week has no open date yet: set the dates on the Content tab.
          {done.skipped.length ? ` Left out: ${done.skipped.map((s) => `${s.title} (${s.reason.toLowerCase()})`).join(", ")}.` : ""}
        </Banner>
      ) : null}
      <Button leadingIcon="content_copy" onClick={() => setOpen(true)}>
        Copy last session&apos;s course
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        width="sm"
        title={`Copy into ${o.course.code}`}
        description="Weeks, items, outline and objectives are copied. Open dates, announcements and progress are not. Videos and files are shared, not uploaded again."
        busy={act.busy !== null}
        onSubmit={async () => {
          const r = await act.run<CopyResult>("copy", "POST", `/content/offerings/${o.id}/copy`, { fromOfferingId: from || null });
          if (r.ok) {
            setDone(r.data);
            setOpen(false);
            router.refresh();
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "copy"} disabled={!sources?.length}>
              Copy course
            </Button>
          </>
        }
      >
        {act.error ? <Banner tone="danger" title={act.error.message ?? "We could not copy the course."} /> : null}
        {!sources ? (
          <p role="status" className="text-body text-ink-2">
            Looking for earlier sessions…
          </p>
        ) : sources.length ? (
          <>
            <SelectField label="Copy from" value={from} onChange={(e) => setFrom(e.target.value)}>
              {sources.map((s) => (
                <option key={s.offeringId} value={s.offeringId}>
                  {s.label}
                  {s.lecturer ? ` · ${s.lecturer}` : ""}
                </option>
              ))}
            </SelectField>
            {src ? (
              <p className="rounded-md bg-subtle p-3 text-body text-ink">
                {src.weeks} weeks · {src.items} items
              </p>
            ) : null}
          </>
        ) : (
          <Banner tone="info" title="Nothing to copy">This course has no content in an earlier session. Start with Add week on the Content tab.</Banner>
        )}
      </Panel>
    </>
  );
}

/** T-06b Set the weeks' open dates in one go (week 1 on a date, then every 7 days). */
export function SetDates({ offeringId, label = "Set open dates" }: { offeringId: string; label?: string }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState("");
  const [every, setEvery] = useState("7");
  const [onlyEmpty, setOnlyEmpty] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <Button variant="secondary" leadingIcon="calendar_today" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {msg ? <span className="sr-only" role="status">{msg}</span> : null}
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        width="sm"
        title="Set open dates"
        description="Each week opens to students on its date. Week 1 opens on the first date, then one week after the other."
        busy={act.busy !== null}
        onSubmit={async () => {
          if (!first) return act.setFields({ firstOpensOn: "Choose the day week 1 opens." });
          const r = await act.run<{ message: string }>("save", "POST", `/content/offerings/${offeringId}/weeks/dates`, { firstOpensOn: first, everyDays: Number(every) || 7, onlyEmpty });
          if (r.ok) {
            setMsg(r.data.message);
            setOpen(false);
            router.refresh();
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "save"}>
              Set dates
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
        <TextField label="Week 1 opens on" type="date" value={first} onChange={(e) => setFirst(e.target.value)} error={act.fields.firstOpensOn} autoFocus />
        <SelectField label="Then a new week every" value={every} onChange={(e) => setEvery(e.target.value)}>
          <option value="7">7 days (weekly)</option>
          <option value="14">14 days (every two weeks)</option>
        </SelectField>
        <Checkbox label="Only weeks with no date yet" hint="Untick to re-date every week." checked={onlyEmpty} onChange={(e) => setOnlyEmpty(e.target.checked)} />
      </Panel>
    </>
  );
}

/** T-08 Settings: outline (600 characters) and up to 8 objectives. */
export function SettingsForm({ o }: { o: Offering }) {
  const router = useRouter();
  const act = useAction();
  const [outline, setOutline] = useState(o.outline ?? "");
  const [objectives, setObjectives] = useState<string[]>(o.objectives.length ? o.objectives : [""]);
  const [saved, setSaved] = useState(false);
  const shownObjectives = objectives.map((x) => x.trim()).filter(Boolean);
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
      <form
        noValidate
        className="flex min-w-0 flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaved(false);
          const r = await act.run("save", "PUT", `/content/offerings/${o.id}`, { outline: outline.trim(), objectives: shownObjectives });
          if (r.ok) {
            setSaved(true);
            router.refresh();
          }
        }}
      >
        {saved ? <Banner tone="success" title="Saved. Students see it under About." /> : null}
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
        <TextArea label="Course outline" value={outline} maxLength={600} onChange={(e) => setOutline(e.target.value)} hint={`${outline.length} / 600 · students read it on the course's About tab`} error={act.fields.outline} />
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-1 text-label text-ink">Objectives (up to 8)</legend>
          {objectives.map((x, i) => (
            <div key={i} className="flex items-center gap-2">
              <span aria-hidden="true" className="w-6 shrink-0 text-right text-label text-ink-2">
                {i + 1}.
              </span>
              <TextField label={<span className="sr-only">Objective {i + 1}</span>} value={x} maxLength={200} placeholder={i === 0 ? "e.g. Explain how a hash table handles collisions" : "e.g. Choose a data structure for a problem and say why"} onChange={(e) => setObjectives(objectives.map((y, k) => (k === i ? e.target.value : y)))} className="flex-1" />
              <Button type="button" variant="ghost" size="sm" onClick={() => setObjectives(objectives.filter((_, k) => k !== i))} aria-label={`Remove objective ${i + 1}`}>
                Remove
              </Button>
            </div>
          ))}
          {act.fields.objectives ? <p className="text-body-sm text-danger">{act.fields.objectives}</p> : null}
          {objectives.length < 8 ? (
            <Button type="button" variant="ghost" leadingIcon="add" className="w-fit" onClick={() => setObjectives([...objectives, ""])}>
              Add an objective
            </Button>
          ) : null}
        </fieldset>
        <p className="rounded-md bg-subtle p-3 text-body-sm text-ink-2">{o.assessment ?? "Coursework and exam weights are set by the ODeL office."}</p>
        <Button type="submit" loading={act.busy === "save"} className="w-fit">
          Save changes
        </Button>
      </form>
      {/* What students see: the student About tab, live as she types. */}
      <section aria-labelledby="preview-title" className="flex min-w-0 flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-col gap-0.5">
          <h2 id="preview-title" className="text-h4 text-ink">
            What students see
          </h2>
          <p className="text-body-sm text-ink-2">{o.course.code} · About tab · updates as you type</p>
        </div>
        <div className="flex flex-col gap-4 rounded-md border border-dashed border-line-strong p-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-label-lg text-ink">About this course</h3>
            <p className="text-body whitespace-pre-line text-ink">{outline.trim() || "Your lecturer has not written an outline yet."}</p>
          </div>
          {shownObjectives.length ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-label-lg text-ink">By the end you can</h3>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-body text-ink">
                {shownObjectives.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {o.assessment ? (
            <p className="rounded-md bg-subtle p-3 text-body text-ink-2">
              <span className="font-semibold text-ink">How it is assessed: </span>
              {o.assessment}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
