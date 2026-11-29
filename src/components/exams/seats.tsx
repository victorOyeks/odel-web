"use client";

// CO-02 give seats (auto-seat by matric order, CO-02b more candidates than computers), confirm and send slips; CO-02c the
// seat list with seat changes; out-of-order seats; invigilators (B9); the attendance sheet PDF (CO-03).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import type { SeatList, SeatingView } from "@/lib/types-b5";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/text-field";

export function Seating({ view: initial }: { view: SeatingView }) {
  const router = useRouter();
  const act = useAction();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [seatsOf, setSeatsOf] = useState<string | null>(null);
  const [invigOf, setInvigOf] = useState<SeatingView["rooms"][number] | null>(null);
  const [oooOf, setOooOf] = useState<SeatingView["rooms"][number] | null>(null);
  const base = `/cbt/slots/${v.slot.id}/centres/${v.centre.id}`;
  const seated = v.rooms.reduce((a, r) => a + r.seated, 0);
  const reload = async () => {
    const r = await api<SeatingView>("GET", base);
    if (r.ok) setV(r.data);
    router.refresh();
  };
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Candidates", v.candidates],
          ["Eligible", v.eligible],
          ["Seated", seated],
          ["Working computers", v.rooms.reduce((a, r) => a + r.workingSeats, 0)],
        ].map(([k, n]) => (
          <div key={k as string} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{Number(n).toLocaleString("en-NG")}</span>
          </div>
        ))}
      </div>
      {msg ? <Banner tone="success" title={msg} /> : null}
      {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
      {v.shortBy ? <Banner tone="warning" title={v.message ?? `${v.shortBy} more candidates than working computers.`}>They stay unseated until the exams unit adds a second sitting; they are told their seat follows.</Banner> : null}
      <div className="flex flex-wrap gap-2">
        {v.unseated.length ? (
          <Button
            leadingIcon="event_seat"
            loading={act.busy === "seat"}
            onClick={async () => {
              const r = await act.run<SeatingView & { message: string }>("seat", "POST", `${base}/seat`, { roomIds: null });
              if (r.ok) {
                setV(r.data);
                setMsg(r.data.message);
              }
            }}
          >
            {`Allocate seats (${v.unseated.length})`}
          </Button>
        ) : null}
        {seated && !v.seatsConfirmed ? (
          <Button variant={v.unseated.length ? "secondary" : "primary"} leadingIcon="send" onClick={() => setConfirm(true)}>
            Confirm seats and send slips
          </Button>
        ) : null}
        {v.seatsConfirmed ? <Badge tone="success">Seats confirmed · slips sent</Badge> : null}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {v.rooms.map((r) => (
            <section key={r.room.id} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="flex-1 text-h4 text-ink">{r.room.name}</h2>
                <span className="text-body text-ink-2">
                  {r.seated} seated · {r.workingSeats} working computers
                </span>
              </div>
              <p className="text-body-sm text-ink-2">Invigilators: {r.invigilators.length ? r.invigilators.map((i) => i.fullName).join(", ") : "none yet"}</p>
              <div className="flex flex-wrap gap-2">
                {r.sitting ? (
                  <>
                    <Button size="sm" variant="secondary" leadingIcon="event_seat" onClick={() => setSeatsOf(r.sitting!.id)}>
                      Seat list
                    </Button>
                    <Button size="sm" variant="ghost" leadingIcon="groups" onClick={() => setInvigOf(r)}>
                      Invigilators
                    </Button>
                    <a href={`/api/v1/cbt/sittings/${r.sitting.id}/attendance-sheet.pdf`} className="inline-flex h-12 items-center gap-1 rounded-md px-3 text-label-sm text-brand hover:bg-brand-subtle md:h-8">
                      <Icon name="print" size={16} /> Attendance sheet
                    </a>
                    <Link href={`/staff/exam-day/${r.sitting.id}`} className="inline-flex h-12 items-center gap-1 rounded-md px-3 text-label-sm text-brand hover:bg-brand-subtle md:h-8">
                      <Icon name="monitor_heart" size={16} /> Console and hall link
                    </Link>
                  </>
                ) : (
                  <span className="text-body-sm text-ink-2">Not used yet: Allocate seats fills rooms in order.</span>
                )}
                <Button size="sm" variant="ghost" leadingIcon="block" onClick={() => setOooOf(r)}>
                  Out-of-order seats
                </Button>
              </div>
            </section>
          ))}
        </div>
        <aside className="flex flex-col gap-3">
          {v.unseated.length ? (
            <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
              <h2 className="text-h4 text-ink">Waiting for a seat ({v.unseated.length})</h2>
              <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto text-body">
                {v.unseated.map((c) => (
                  <li key={c.id} className="flex justify-between gap-2">
                    <span className="text-ink">{c.student.fullName}</span>
                    <span className="font-mono text-body-sm text-ink-2">{c.student.matricNumber}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {v.notEligible.length ? (
            <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
              <h2 className="text-h4 text-ink">Not eligible ({v.notEligible.length})</h2>
              <p className="text-body-sm text-ink-2">Never seated and no slip. They were told what to do (pay the fee, or register).</p>
              <ul className="flex flex-col gap-1 text-body">
                {v.notEligible.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2">
                    <span className="text-ink">{c.student.fullName}</span>
                    <Badge tone="danger">{c.eligibilityLabel ?? "Not eligible"}</Badge>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        icon="send"
        iconClassName="text-brand"
        title="Confirm seats and send slips?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Not yet
            </Button>
            <Button
              loading={act.busy === "confirm"}
              onClick={async () => {
                const r = await act.run<{ message: string }>("confirm", "POST", `${base}/confirm`);
                setConfirm(false);
                if (r.ok) {
                  setMsg(r.data.message);
                  await reload();
                }
              }}
            >
              Confirm and send
            </Button>
          </>
        }
      >
        {`${seated} candidates get their slip by email with the seat and a slip code. A seat changed later sends that candidate a new slip.${v.unseated.length ? ` ${v.unseated.length} still have no seat.` : ""}`}
      </Dialog>
      {seatsOf ? <SeatListPanel sittingId={seatsOf} onClose={() => setSeatsOf(null)} onChanged={reload} /> : null}
      {invigOf?.sitting ? <InvigilatorsPanel centreId={v.centre.id} sittingId={invigOf.sitting.id} current={invigOf.invigilators.map((i) => i.id)} onClose={() => setInvigOf(null)} onSaved={reload} /> : null}
      {oooOf ? <OutOfOrderPanel roomId={oooOf.room.id} current={oooOf.room.outOfOrder ?? []} letter={oooOf.room.letter ?? "A"} name={oooOf.room.name} onClose={() => setOooOf(null)} onSaved={reload} /> : null}
    </>
  );
}

function SeatListPanel({ sittingId, onClose, onChanged }: { sittingId: string; onClose: () => void; onChanged: () => void }) {
  const act = useAction();
  const [list, setList] = useState<SeatList | null>(null);
  const [moving, setMoving] = useState<{ id: string; name: string; seat: string } | null>(null);
  const [to, setTo] = useState("");
  const load = () => api<SeatList>("GET", `/cbt/sittings/${sittingId}/seats`).then((r) => r.ok && setList(r.data));
  useEffect(() => {
    let alive = true;
    api<SeatList>("GET", `/cbt/sittings/${sittingId}/seats`).then((r) => alive && r.ok && setList(r.data));
    return () => {
      alive = false;
    };
  }, [sittingId]);
  const free = list?.items.filter((s) => !s.candidate && !s.outOfOrder).map((s) => s.seat) ?? [];
  return (
    <Panel open variant="sheet" onClose={onClose} title={list ? `Seat list · ${list.sitting.room}` : "Seat list"} description="Change a seat before the exam starts. On the day, move a candidate from the console.">
      {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
      {!list ? <p className="text-body text-ink-2">Loading…</p> : null}
      {moving ? (
        <form
          className="flex flex-col gap-2 rounded-md border border-line p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await act.run("move", "PUT", `/cbt/candidates/${moving.id}/seat`, { sittingId, seat: to });
            if (r.ok) {
              setMoving(null);
              await load();
              onChanged();
            }
          }}
        >
          <p className="text-body text-ink">{`Move ${moving.name} from ${moving.seat} to`}</p>
          <TextField label="New seat" value={to} onChange={(e) => setTo(e.target.value.toUpperCase())} hint={free.length ? `Free: ${free.slice(0, 8).join(", ")}${free.length > 8 ? "…" : ""}` : "No free seats."} />
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => setMoving(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "move"}>
              Change seat
            </Button>
          </div>
        </form>
      ) : null}
      <ul className="flex flex-col">
        {list?.items.map((s) => (
          <li key={s.seat} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
            <span className="w-14 font-mono text-label text-ink">{s.seat}</span>
            {s.outOfOrder ? (
              <Badge tone="danger">Out of order</Badge>
            ) : s.candidate ? (
              <>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body text-ink">{s.candidate.student.fullName}</span>
                  <span className="font-mono text-body-sm text-ink-2">{s.candidate.student.matricNumber}</span>
                </span>
                {list.sitting.status === "SCHEDULED" ? (
                  <Button size="sm" variant="ghost" onClick={() => (setMoving({ id: s.candidate!.id, name: s.candidate!.student.fullName, seat: s.seat }), setTo(free[0] ?? ""))}>
                    Change
                  </Button>
                ) : null}
              </>
            ) : (
              <span className="text-body text-ink-3">Free</span>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function InvigilatorsPanel({ centreId, sittingId, current, onClose, onSaved }: { centreId: string; sittingId: string; current: string[]; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [people, setPeople] = useState<{ id: string; fullName: string; email: string }[] | null>(null);
  const [ids, setIds] = useState(current);
  useEffect(() => {
    let alive = true;
    api<{ items: { id: string; fullName: string; email: string }[] }>("GET", `/cbt/centres/${centreId}/invigilators`).then((r) => alive && setPeople(r.ok ? r.data.items : []));
    return () => {
      alive = false;
    };
  }, [centreId]);
  return (
    <Panel
      open
      onClose={onClose}
      title="Invigilators for this room"
      description="People with the Invigilator role at this centre (give it on People & roles). They run the console for this sitting."
      onSubmit={async () => {
        const r = await act.run("save", "PUT", `/cbt/sittings/${sittingId}/invigilators`, { userIds: ids });
        if (r.ok) {
          onClose();
          onSaved();
        }
      }}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            Save invigilators
          </Button>
        </>
      }
    >
      {act.error ? <Banner tone="danger" title={act.fields.userIds ?? act.error.message ?? "That did not save."} /> : null}
      {!people ? <p className="text-body text-ink-2">Loading…</p> : null}
      {people && !people.length ? <p className="text-body text-ink-2">Nobody has the Invigilator role at this centre yet. Ask the ODeL admin to give it on People &amp; roles.</p> : null}
      {people?.map((p) => (
        <Checkbox key={p.id} label={p.fullName} hint={p.email} checked={ids.includes(p.id)} onChange={(e) => setIds((xs) => (e.target.checked ? [...xs, p.id] : xs.filter((x) => x !== p.id)))} />
      ))}
    </Panel>
  );
}

function OutOfOrderPanel({ roomId, current, letter, name, onClose, onSaved }: { roomId: string; current: string[]; letter: string; name: string; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [seats, setSeats] = useState(current.join(", "));
  const [note, setNote] = useState("");
  return (
    <Panel
      open
      onClose={onClose}
      title={`Out-of-order seats · ${name}`}
      description="Seats here are never given to a candidate. A seat already given must be changed first."
      onSubmit={async () => {
        const r = await act.run("save", "PUT", `/cbt/rooms/${roomId}/out-of-order`, { seats: seats.split(/[\s,]+/).filter(Boolean), note });
        if (r.ok) {
          onClose();
          onSaved();
        }
      }}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={act.busy === "save"}>
            Save
          </Button>
        </>
      }
    >
      {act.error ? <Banner tone="danger" title={act.fields.seats ?? act.error.message ?? "That did not save."} /> : null}
      <TextField label="Seats" value={seats} onChange={(e) => setSeats(e.target.value.toUpperCase())} placeholder={`${letter}-27, ${letter}-31`} hint="Separate seats with commas. Leave empty to clear the list." />
      <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Monitor broken" />
    </Panel>
  );
}
