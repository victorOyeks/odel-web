"use client";

// Hall computers on the exam-day console (docs/api-b5-cbt.md §5 "Hall computers", §6): sign-in works only on computers set up
// for the room. "Set up a computer" shows a short setup code (large, readable from the back of the room, with a QR code)
// that works on any number of computers for 10 minutes; the list shows each set-up computer (seat, when, last seen, who is
// writing there) with Remove. Set-up belongs to the room, so every sitting in the room shares it.
import { useCallback, useEffect, useState } from "react";
import { renderSVG } from "uqr";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import type { ConsoleView, HallComputerList, SetupCode } from "@/lib/types-b5";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

export function HallComputersCard({ v, roomName, onChanged }: { v: ConsoleView; roomName: string; onChanged: (message?: string) => void }) {
  const [open, setOpen] = useState<"code" | "list" | null>(null);
  const count = v.computers?.count ?? 0;
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-h4 text-ink">Computers</h2>
        <Badge tone={count ? "success" : "warning"}>{v.computers?.label ?? "No computers set up yet"}</Badge>
      </div>
      <p className="text-body-sm text-ink-2">
        Candidates can sign in only on computers set up for {roomName}. Set each one up once: it stays set up for 30 days and for every exam in this room.
      </p>
      <div className="flex flex-wrap gap-2">
        {v.canEdit ? (
          <Button size="sm" leadingIcon="add" onClick={() => setOpen("code")}>
            Set up a computer
          </Button>
        ) : null}
        <Button size="sm" variant="secondary" leadingIcon="computer" onClick={() => setOpen("list")}>
          See computers
        </Button>
      </div>
      {open === "code" ? <SetupCodePanel sittingId={v.id} roomName={roomName} onClose={() => (setOpen(null), onChanged())} /> : null}
      {open === "list" ? <ComputersPanel sittingId={v.id} roomName={roomName} canEdit={v.canEdit} onClose={() => (setOpen(null), onChanged())} onRemoved={(m) => onChanged(m)} /> : null}
    </section>
  );
}

/** The setup code, large, with how long it still works; a new one when it runs out while the panel is open. */
function SetupCodePanel({ sittingId, roomName, onClose }: { sittingId: string; roomName: string; onClose: () => void }) {
  const act = useAction();
  const [code, setCode] = useState<SetupCode | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [count, setCount] = useState<string | null>(null);
  const { run } = act;
  const fresh = useCallback(async () => {
    const r = await run<SetupCode>("code", "POST", `/cbt/console/sittings/${sittingId}/setup-code`);
    if (r.ok) {
      setCode(r.data);
      setOffset(Date.parse(r.data.serverTime) - Date.now());
    }
  }, [run, sittingId]);
  // one code when the panel opens (deferred, so a double mount in development makes only one)
  useEffect(() => {
    const t = setTimeout(() => void fresh(), 0);
    return () => clearTimeout(t);
  }, [fresh]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  // how many are set up, as computers are set up with this code
  useEffect(() => {
    let alive = true;
    const load = () => api<HallComputerList>("GET", `/cbt/console/sittings/${sittingId}/computers`).then((r) => alive && r.ok && setCount(r.data.label));
    void load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [sittingId]);
  const left = code ? Math.round((Date.parse(code.expiresAt) - (now + offset)) / 1000) : null;
  const ranOut = left !== null && left <= 0;
  const link = code && typeof window !== "undefined" ? `${window.location.origin}${code.hallLink}&setup=${code.code}` : null;
  return (
    <Panel
      open
      width="lg"
      onClose={onClose}
      title={`Set up a computer in ${roomName}`}
      description="On each hall computer: open the hall link, then type this code. No staff sign-in is needed there. The computer needs the internet while it is set up."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Done
          </Button>
          <Button variant="secondary" leadingIcon="refresh" loading={act.busy === "code"} onClick={() => void fresh()}>
            New code
          </Button>
        </>
      }
    >
      {act.error ? <Banner tone="danger" title={act.error.message ?? "The code could not be made. Try again."} /> : null}
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-center">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="text-label text-ink-2">Setup code</span>
          <span data-testid="setup-code" className={`font-mono text-[56px] leading-none font-bold tracking-[0.18em] sm:text-[72px] ${ranOut ? "text-ink-3 line-through" : "text-ink"}`} aria-live="polite">
            {code ? code.display : "··· ···"}
          </span>
          <span className="text-body text-ink-2" role="status">
            {!code ? "Making a code…" : ranOut ? "This code has run out. Press New code." : `Works on any number of computers for ${mmss(left ?? 0)} more (until ${code.expiresLabel}).`}
          </span>
          {count ? <span className="text-body-sm text-ink-2">{count} in {roomName}</span> : null}
        </div>
        {link && !ranOut ? (
          <div className="flex flex-col items-center gap-1">
            <span className="size-36 rounded-md border border-line bg-white p-2" aria-label="QR code of the hall link with this setup code" role="img" dangerouslySetInnerHTML={{ __html: renderSVG(link, { border: 0, ecc: "M" }) }} />
            <span className="text-caption text-ink-3">A tablet can scan this instead</span>
          </div>
        ) : null}
      </div>
      <ul className="flex flex-col gap-1 rounded-md bg-subtle p-3 text-body-sm text-ink-2">
        <li>Type the seat on the desk too (for example A-14), so you can tell the computers apart.</li>
        <li>A computer set up earlier keeps working when the internet drops. Setting one up needs the internet.</li>
        <li>Candidates never see or type this code: they sign in with their matric number and slip code.</li>
      </ul>
    </Panel>
  );
}

function ComputersPanel({ sittingId, roomName, canEdit, onClose, onRemoved }: { sittingId: string; roomName: string; canEdit: boolean; onClose: () => void; onRemoved: (m: string) => void }) {
  const act = useAction();
  const [list, setList] = useState<HallComputerList | null>(null);
  const [confirm, setConfirm] = useState<HallComputerList["items"][number] | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await api<HallComputerList>("GET", `/cbt/console/sittings/${sittingId}/computers`);
    if (r.ok) setList(r.data);
  }, [sittingId]);
  useEffect(() => {
    let alive = true;
    api<HallComputerList>("GET", `/cbt/console/sittings/${sittingId}/computers`).then((r) => alive && r.ok && setList(r.data));
    const t = setInterval(() => void load(), 10_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [sittingId, load]);
  const remove = async () => {
    if (!confirm) return;
    const r = await act.run<HallComputerList>("remove", "POST", `/cbt/console/sittings/${sittingId}/computers/${confirm.id}/remove`, { reason: reason.trim() || null });
    if (r.ok) {
      setList(r.data);
      setMsg(r.data.message ?? null);
      setConfirm(null);
      setReason("");
      if (r.data.message) onRemoved(r.data.message);
    }
  };
  return (
    <Panel open variant="sheet" width="lg" onClose={onClose} title={`Computers in ${roomName}`} description={list ? `${list.label}. Each stays set up for ${list.computerDays} days from when it was set up.` : "Loading…"}>
      {msg ? <Banner tone="success" title={msg} /> : null}
      {confirm ? (
        <div className="flex flex-col gap-3 rounded-lg border border-danger-line bg-danger-subtle p-4">
          <p className="text-label text-ink">Remove {confirm.label ? `computer ${confirm.label}` : "this computer"}?</p>
          <p className="text-body-sm text-ink">
            It stops at once: nobody can sign in on it until it is set up again.
            {confirm.candidate ? ` ${confirm.candidate.fullName} is writing there: the clock pauses until ${confirm.candidate.fullName.split(" ")[0]} signs in on another set-up computer, and answers not yet sent from this one are not accepted.` : ""}
          </p>
          <TextField label="Why? (optional)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Screen flickering" />
          {act.error ? <p className="text-body-sm text-danger">{act.error.message}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" loading={act.busy === "remove"} onClick={() => void remove()}>
              Remove computer
            </Button>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Keep it
            </Button>
          </div>
        </div>
      ) : null}
      {list && !list.items.length ? <p className="text-body text-ink-2">No computers are set up for this room yet. Use Set up a computer, then type the code on each computer.</p> : null}
      <ul className="flex flex-col divide-y divide-line">
        {(list?.items ?? []).map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
            <Icon name="computer" className="text-icon-2" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-label text-ink">{c.label ?? "No seat given"}</span>
                {c.expired ? <Badge tone="danger">Ran out</Badge> : c.expiringSoon ? <Badge tone="warning">Runs out soon</Badge> : null}
                {c.candidate ? <Badge tone="info">{`${c.candidate.fullName} writing`}</Badge> : null}
              </span>
              <span className="text-body-sm text-ink-2">{`Set up ${c.enrolledLabel} · last used ${c.lastSeenLabel} · ${c.expired ? "ran out" : "runs out"} ${c.expiresLabel}`}</span>
            </div>
            {canEdit ? (
              <Button size="sm" variant="ghost" leadingIcon="delete" onClick={() => (setConfirm(c), setMsg(null), act.reset())}>
                Remove
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
