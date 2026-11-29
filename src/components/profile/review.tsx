"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { REQUEST_TONE_B3, initialsOf } from "@/lib/b3";
import { cn } from "@/lib/cn";
import { formatDate, formatShort, formatWhen } from "@/lib/format";
import type { ProfileChange, ProfileRequestDetail, StaffProfileRequest } from "@/lib/types-b3";
import { useAction } from "@/lib/use-action";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { SkeletonLine } from "@/components/ui/skeleton";

const show = (field: string | null | undefined, v: string | null | undefined) => (!v ? "Nothing" : field === "DATE_OF_BIRTH" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDate(v) : v);

/** The ODeL office's review of name, date-of-birth, gender corrections and photos: list beside the chosen request. */
export function ProfileRequests({ items, selectedId, canDecide, empty }: { items: StaffProfileRequest[]; selectedId: string | null; canDecide: boolean; empty: React.ReactNode }) {
  const router = useRouter();
  const [sel, setSel] = useState<string | null>(selectedId);
  const [done, setDone] = useState<string | null>(null);
  const select = (id: string | null) => {
    setSel(id);
    const u = new URL(window.location.href);
    if (id) u.searchParams.set("id", id);
    else u.searchParams.delete("id");
    window.history.replaceState(null, "", u);
  };
  return (
    <div className="flex flex-col gap-4">
      {done ? <Banner tone="success" title={done} /> : null}
      {!items.length && !sel ? empty : null}
      <div className={cn(!items.length && !sel ? "hidden" : "grid", "gap-4 lg:grid-cols-[minmax(280px,380px)_minmax(0,1fr)] lg:items-start")}>
        <ul aria-label="Requests" className={cn("flex-col overflow-hidden rounded-lg border border-line bg-surface", sel ? "hidden lg:flex" : "flex")}>
          {items.map((r) => (
            <li key={r.id} className="border-b border-line last:border-0">
              <button type="button" onClick={() => select(r.id)} aria-current={sel === r.id ? "true" : undefined} className={cn("flex w-full items-start gap-3 p-4 text-left hover:bg-subtle", sel === r.id && "bg-brand-subtle")}>
                <Avatar initials={initialsOf(r.student.fullName)} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-label text-ink">{r.student.fullName}</span>
                  <span className="truncate text-body-sm text-ink-2">{r.kind === "PHOTO" ? "New photo" : `${r.fieldLabel}: ${show(r.field, r.currentValue)} → ${show(r.field, r.requestedValue)}`}</span>
                  <span className="text-body-sm text-ink-3">
                    {formatShort(r.submittedAt)} · {r.student.matricNumber}
                    {r.student.centre ? ` · ${r.student.centre.shortName ?? r.student.centre.name}` : ""}
                  </span>
                </span>
                {r.status !== "PENDING" ? <Badge tone={REQUEST_TONE_B3[r.status]}>{r.statusLabel}</Badge> : null}
              </button>
            </li>
          ))}
        </ul>
        <div className={cn(sel ? "flex" : "hidden lg:flex", "min-w-0 flex-col")}>
          {sel ? (
            <Detail
              key={sel}
              id={sel}
              canDecide={canDecide}
              onBack={() => select(null)}
              onDecided={(m) => {
                setDone(m);
                select(null);
                router.refresh();
              }}
            />
          ) : (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong p-6 text-center text-body text-ink-2">
              <Icon name="badge" size={32} className="text-icon-2" />
              Choose a request to see what changes and the proof.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Detail({ id, canDecide, onBack, onDecided }: { id: string; canDecide: boolean; onBack: () => void; onDecided: (m: string) => void }) {
  const [d, setD] = useState<ProfileRequestDetail | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [declining, setDeclining] = useState(false);
  const [proofErr, setProofErr] = useState<string | null>(null);
  const act = useAction();
  useEffect(() => {
    let alive = true;
    api<ProfileRequestDetail>("GET", `/students/profile-requests/${id}`).then((x) => {
      if (!alive) return;
      if (x.ok) setD(x.data);
      else setFailed(x.error.message ?? "We could not load this request.");
    });
    return () => {
      alive = false;
    };
  }, [id]);

  async function decide(what: "approve" | "decline") {
    if (!d) return;
    const r = await act.run<ProfileRequestDetail>(what, "POST", `/students/profile-requests/${id}/${what}`, { note: note.trim() || null });
    const first = d.student.fullName.split(" ")[0];
    if (r.ok) {
      setDeclining(false);
      onDecided(what === "approve" ? `Approved. ${d.student.fullName}'s record is updated and ${first} gets an email.` : `Declined. ${first} gets an email with your note.`);
    } else if (r.error.error === "not_pending") {
      const fresh = await api<ProfileRequestDetail>("GET", `/students/profile-requests/${id}`);
      if (fresh.ok) setD(fresh.data);
    }
  }

  async function openProof() {
    setProofErr(null);
    const w = window.open("", "_blank");
    const r = await api<{ url: string }>("GET", `/students/profile-requests/${id}/proof`);
    if (r.ok && w) w.location.href = r.data.url;
    else {
      w?.close();
      setProofErr(r.ok ? "Your browser blocked the new tab. Allow pop-ups for this site and try again." : (r.error.message ?? "We could not open the file. Try again."));
    }
  }

  const back = (
    <button type="button" onClick={onBack} className="inline-flex min-h-12 w-fit items-center gap-1 font-semibold text-brand lg:hidden">
      <Icon name="arrow_back" /> All requests
    </button>
  );
  if (failed)
    return (
      <div className="flex flex-col gap-3">
        {back}
        <Banner tone="danger" title="Could not load this request">
          {failed} Go back to the list and try again.
        </Banner>
      </div>
    );
  if (!d)
    return (
      <div role="status" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
        <span className="sr-only">Loading the request</span>
        <SkeletonLine className="w-1/2" />
        <SkeletonLine className="h-24 w-full" />
      </div>
    );
  const r = d.request;
  const first = d.student.fullName.split(" ")[0];
  return (
    <section aria-labelledby="pr-title" className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6">
      {back}
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="pr-title" className="text-h3 text-ink">
            {r.kind === "PHOTO" ? "New photo" : r.fieldLabel} · {d.student.fullName}
          </h2>
          <p className="text-body-sm text-ink-2">
            {d.student.matricNumber}
            {d.student.centre ? ` · ${d.student.centre.name}` : ""} · sent {formatWhen(r.submittedAt)}
          </p>
        </div>
        <Badge tone={REQUEST_TONE_B3[r.status]}>{r.status === "PENDING" ? "Waiting for you" : r.statusLabel}</Badge>
      </div>
      {r.kind === "PHOTO" ? (
        <div className="grid grid-cols-2 gap-3">
          {[
            ["On record now", d.currentPhotoUrl],
            ["New photo", d.newPhotoUrl],
          ].map(([label, url]) => (
            <figure key={label} className="flex flex-col items-center gap-2 rounded-md bg-subtle p-3">
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt={`${label}: ${d.student.fullName}`} className="aspect-square w-full max-w-48 rounded-md object-cover" />
              ) : (
                <span className="flex aspect-square w-full max-w-48 items-center justify-center rounded-md bg-muted text-h2 text-ink-3">{initialsOf(d.student.fullName)}</span>
              )}
              <figcaption className="text-label-sm text-ink-2">{label}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-0.5 rounded-md bg-subtle p-3">
            <dt className="text-label-sm text-ink-2">On record now</dt>
            <dd className="text-label-lg text-ink">{show(r.field, r.currentValue)}</dd>
          </div>
          <div className="flex flex-col gap-0.5 rounded-md bg-brand-subtle p-3">
            <dt className="text-label-sm text-ink-2">Should be</dt>
            <dd className="text-label-lg text-ink">{show(r.field, r.requestedValue)}</dd>
          </div>
        </dl>
      )}
      {r.note ? (
        <div className="flex flex-col gap-1 rounded-md bg-subtle p-3">
          <p className="text-label-sm text-ink-2">{first} says</p>
          <p className="text-body text-ink">“{r.note}”</p>
        </div>
      ) : null}
      {r.proof && r.kind !== "PHOTO" ? (
        <div className="flex flex-col gap-1">
          <p className="text-label text-ink">Proof</p>
          <button type="button" onClick={openProof} className="flex w-fit items-center gap-2 rounded-md border border-line px-3 py-2.5 text-left hover:bg-subtle">
            <Icon name={r.proof.type === "PDF" ? "picture_as_pdf" : "image"} className="text-brand" />
            <span className="text-label text-ink">
              {r.proof.fileName} · {r.proof.type} · {r.proof.sizeLabel}
            </span>
            <Icon name="open_in_new" size={16} className="text-icon-2" />
          </button>
          {proofErr ? <p className="text-body-sm text-danger">{proofErr}</p> : null}
        </div>
      ) : null}
      {r.status === "PENDING" ? (
        <Banner tone="info" title="If you approve">
          {r.kind === "PHOTO" ? "The new photo replaces the old one on the exam slip and attendance lists." : `${d.student.fullName}'s ${r.fieldLabel?.replace(" spelling", "").toLowerCase()} changes at once; exam slips, results and lists use it from now on.`} {first} gets an email.
        </Banner>
      ) : null}
      {r.decision ? (
        <Banner tone={r.status === "APPROVED" ? "success" : "danger"} title={`${r.statusLabel} by ${r.decision.by} · ${formatWhen(r.decision.at)}`}>
          {r.decision.note ? `“${r.decision.note}”` : null}
        </Banner>
      ) : null}
      {act.error && !declining ? <Banner tone="danger" title="That did not work">{act.error.message}</Banner> : null}
      {r.status === "PENDING" && canDecide ? (
        <>
          <TextArea label="Note to the student (optional if you approve)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} hint={`${note.length} / 500`} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeclining(true)}>
              Decline
            </Button>
            <Button leadingIcon="check" loading={act.busy === "approve"} onClick={() => decide("approve")}>
              Approve
            </Button>
          </div>
        </>
      ) : r.status === "PENDING" ? (
        <p className="text-body-sm text-ink-2">Only an ODeL admin can decide this request.</p>
      ) : null}
      {declining ? (
        <Panel
          open
          width="sm"
          onClose={() => setDeclining(false)}
          title={`Decline ${first}'s request?`}
          description="Tell the student what to do next. They see your note in the email."
          onSubmit={() => {
            if (note.trim().length < 5) return act.setFields({ note: "Write a short note (5 to 500 characters): tell the student what to do next." });
            void decide("decline");
          }}
          footer={
            <>
              <Button type="button" variant="ghost" onClick={() => setDeclining(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={act.busy === "decline"}>
                Decline
              </Button>
            </>
          }
        >
          {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title="Not declined">{act.error.message}</Banner> : null}
          <TextArea label="Note to the student (required)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="The birth certificate photo is not readable. Upload a clearer copy." hint={`${note.trim().length} / 500`} error={act.fields.note} autoFocus />
        </Panel>
      ) : null}
    </section>
  );
}

/** W-22b "Changes": every change to the record (by the student, an approved request or the office). */
export function ProfileChanges({ studentId }: { studentId: string }) {
  const [items, setItems] = useState<ProfileChange[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  // 10 a page, newest first; "Show 10 more" adds the next page.
  useEffect(() => {
    api<{ items: ProfileChange[]; total: number }>("GET", `/students/${studentId}/profile-changes?size=10&page=0`).then((r) => {
      if (!r.ok) return setErr(true);
      setItems(r.data.items);
      setTotal(r.data.total);
      setPage(0);
    });
  }, [studentId]);
  async function more() {
    setBusy(true);
    const r = await api<{ items: ProfileChange[]; total: number }>("GET", `/students/${studentId}/profile-changes?size=10&page=${page + 1}`);
    setBusy(false);
    if (!r.ok) return setErr(true);
    setItems((x) => [...(x ?? []), ...r.data.items]);
    setTotal(r.data.total);
    setPage(page + 1);
  }
  if (err) return <p className="text-body-sm text-ink-2">We could not load the changes. Close and open the record again.</p>;
  if (!items) return <SkeletonLine className="w-2/3" />;
  if (!items.length) return <p className="text-body-sm text-ink-2">No changes since the record was imported.</p>;
  return (
    <ol className="flex flex-col gap-2">
      {items.map((c, i) => (
        <li key={`${c.at}-${i}`} className="flex flex-col gap-0.5 rounded-md bg-subtle p-3">
          <p className="text-label text-ink">
            {c.fieldLabel}: {show(c.field, c.oldValue)} → {show(c.field, c.newValue)}
          </p>
          <p className="text-body-sm text-ink-2">
            {formatWhen(c.at)} · {c.sourceLabel}
            {c.by && c.source !== "STUDENT" ? ` · ${c.by.fullName}` : ""}
          </p>
        </li>
      ))}
      {items.length < total ? (
        <li>
          <Button size="sm" variant="secondary" loading={busy} onClick={() => void more()}>
            {`Show ${Math.min(10, total - items.length)} more`}
          </Button>
          <span className="ml-3 text-body-sm text-ink-2">{`${items.length} of ${total}`}</span>
        </li>
      ) : null}
    </ol>
  );
}
