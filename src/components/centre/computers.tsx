"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/cn";
import type { CbtRoom, SeatFault } from "@/lib/types-b7";
import { Toast } from "@/components/b7/client-bits";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

export interface RoomInfo {
  room: CbtRoom;
  faults: SeatFault[];
  lastCheck: string;
}

const today = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const seatLabel = (letter: string, n: number) => `${letter}-${String(n).padStart(2, "0")}`;

/**
 * CD-04 rooms and computers: each room's seats (out of service greyed), CD-04b mark out of service with the capacity change
 * (30 → 28), CD-04d back in service from "Mark fixed" or a greyed seat, CD-04g record a check, CD-04h the room after a fix.
 */
export function ComputersView({ rooms, canWrite }: { rooms: RoomInfo[]; canWrite: boolean }) {
  const router = useRouter();
  const computerRooms = rooms.filter((r) => r.room.computers > 0);
  const [sel, setSel] = useState(computerRooms[0]?.room.id ?? "");
  const [toast, setToast] = useState<string | null>(null);
  const [dlg, setDlg] = useState<null | { kind: "out" } | { kind: "fix"; seat: string } | { kind: "check" }>(null);
  const cur = rooms.find((r) => r.room.id === sel) ?? computerRooms[0];
  const act = useAction();
  const [seats, setSeats] = useState("");
  const [note, setNote] = useState("");
  const [backBy, setBackBy] = useState("");
  const [fixedOn, setFixedOn] = useState(today());
  const [checkedOn, setCheckedOn] = useState(today());
  const [allWorking, setAllWorking] = useState("yes");

  const open = (d: NonNullable<typeof dlg>) => {
    act.reset();
    setNote("");
    setSeats(d.kind === "fix" ? "" : "");
    setBackBy("");
    setFixedOn(today());
    setCheckedOn(today());
    setAllWorking("yes");
    setDlg(d);
  };
  const newSeats = seats.split(/[\s,]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
  const before = cur?.room.workingSeats ?? 0;
  const after = cur ? Math.max(0, before - newSeats.filter((s) => !cur.room.outOfOrder.includes(s)).length) : 0;

  return (
    <div className="flex flex-col gap-4">
      <Toast text={toast} onClose={() => setToast(null)} />
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Rooms and computers</caption>
          <thead className="bg-subtle text-label-sm text-ink-2">
            <tr>
              {["Room", "Seats", "Computers", "Working", "Out of service", "Last check"].map((h) => (
                <th key={h} scope="col" className="h-10 px-4 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r.room.id} className={cn("border-t border-line", r.room.id === cur?.room.id && "bg-brand-subtle")}>
                <th scope="row" className="px-4 py-2 font-normal">
                  {r.room.computers ? (
                    <button type="button" onClick={() => setSel(r.room.id)} className="min-h-12 text-left font-semibold text-brand hover:underline md:min-h-0" aria-pressed={r.room.id === cur?.room.id}>
                      {r.room.name}
                    </button>
                  ) : (
                    <span className="font-semibold text-ink">{r.room.name}</span>
                  )}
                </th>
                <td className="px-4 font-mono tabular-nums">{r.room.seats}</td>
                <td className="px-4 font-mono tabular-nums">{r.room.computers || "—"}</td>
                <td className="px-4 font-mono tabular-nums">{r.room.computers ? r.room.workingSeats : "Paper and tutorials"}</td>
                <td className="px-4 py-2">
                  {r.faults.length ? (
                    <ul className="flex flex-col gap-1">
                      {r.faults.map((f) => (
                        <li key={f.seat} className="flex flex-wrap items-center gap-2 text-body">
                          <span className="font-mono font-semibold text-ink">{f.seat}</span>
                          {f.backBy ? <span className="text-body-sm text-ink-2">back by {f.backBy}</span> : null}
                          {canWrite ? (
                            <button type="button" className="min-h-12 text-label text-brand hover:underline md:min-h-0" onClick={() => { setSel(r.room.id); open({ kind: "fix", seat: f.seat }); }}>
                              Mark fixed<span className="sr-only"> · {f.seat}</span>
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-ink-2">None</span>
                  )}
                </td>
                <td className="px-4 text-body text-ink-2">{r.room.computers ? r.lastCheck : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {cur ? (
        <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6" aria-label={`${cur.room.name} seats`}>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="min-w-0 flex-1 text-h4 text-ink">
              {cur.room.name} · {cur.room.workingSeats} of {cur.room.computers} working
            </h2>
            {canWrite ? (
              <>
                <Button variant="secondary" size="sm" leadingIcon="block" onClick={() => open({ kind: "out" })}>
                  Mark out of service
                </Button>
                <Button variant="secondary" size="sm" leadingIcon="checklist" onClick={() => open({ kind: "check" })}>
                  Record a check
                </Button>
              </>
            ) : null}
          </div>
          <p className="text-body-sm text-ink-2">
            {cur.lastCheck}. Exam capacity follows the working computers. {canWrite ? "Tap a grey seat to put it back in service." : ""}
          </p>
          <ul className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-10" aria-label="Seats">
            {Array.from({ length: cur.room.computers }, (_, i) => {
              const label = seatLabel(cur.room.letter, i + 1);
              const out = cur.room.outOfOrder.includes(label);
              return (
                <li key={label}>
                  <button
                    type="button"
                    disabled={!out || !canWrite}
                    onClick={() => open({ kind: "fix", seat: label })}
                    className={cn(
                      "flex h-11 w-full items-center justify-center rounded-md border font-mono text-body-sm",
                      out ? "border-dashed border-line-strong bg-subtle text-ink-3 line-through enabled:hover:border-brand" : "border-line bg-surface text-ink",
                    )}
                    aria-label={out ? `${label} out of service${canWrite ? ", put back in service" : ""}` : `${label} working`}
                  >
                    {out ? <Icon name="block" size={16} /> : null}
                    {label}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <Banner tone="info" title="No computer rooms at this centre">Rooms for tutorials and paper exams are listed above. The ODeL office adds rooms on Centres.</Banner>
      )}

      {cur ? (
        <>
          <Panel
            open={dlg?.kind === "out"}
            onClose={() => setDlg(null)}
            title="Mark computers out of service"
            description={`${cur.room.name}: seats ${seatLabel(cur.room.letter, 1)} to ${seatLabel(cur.room.letter, cur.room.computers)}.`}
            busy={act.busy === "out"}
            onSubmit={async () => {
              const all = [...new Set([...cur.room.outOfOrder, ...newSeats])];
              const r = await act.run<CbtRoom>("out", "PUT", `/cbt/rooms/${cur.room.id}/out-of-order`, { seats: all, note: note || null, ...(backBy ? { backBy } : {}) });
              if (r.ok) {
                setDlg(null);
                setToast(`${newSeats.join(", ")} out of service · ${cur.room.name} now has ${r.data.workingSeats} working (was ${before})`);
                router.refresh();
              }
            }}
            footer={
              <>
                <Button type="button" variant="ghost" onClick={() => setDlg(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={act.busy === "out"}>
                  Mark out of service
                </Button>
              </>
            }
          >
            {act.error && !act.fields.seats ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
            <TextField label="Computers (seat numbers)" placeholder={`${seatLabel(cur.room.letter, 7)}, ${seatLabel(cur.room.letter, 12)}`} value={seats} onChange={(e) => setSeats(e.target.value)} error={act.fields.seats} required hint="Separate seats with commas." />
            <TextArea label="What is wrong (optional)" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
            <TextField label="Expected back by (optional)" type="date" value={backBy} min={today()} onChange={(e) => setBackBy(e.target.value)} />
            {newSeats.length ? (
              <p className="rounded-md bg-warning-subtle p-3 text-body text-warning-ink" role="status">
                {cur.room.name} exam capacity: {before} → {after} working computers.
              </p>
            ) : null}
          </Panel>

          <Panel
            open={dlg?.kind === "fix"}
            onClose={() => setDlg(null)}
            title={dlg?.kind === "fix" ? `Put ${dlg.seat} back in service` : "Back in service"}
            description={(() => {
              const f = dlg?.kind === "fix" ? cur.faults.find((x) => x.seat === dlg.seat) : null;
              if (!f) return cur.room.name;
              // A seat put out of service before B7 kept no fault record: no date, no name.
              const reported = f.reportedAt ? ` · reported ${f.reportedAt.slice(0, 10)}${f.reportedBy ? ` by ${f.reportedBy}` : ""}` : "";
              return `${cur.room.name}${reported}${f.note ? ` · ${f.note}` : ""}`;
            })()}
            busy={act.busy === "fix"}
            onSubmit={async () => {
              if (dlg?.kind !== "fix") return;
              const r = await act.run<CbtRoom>("fix", "POST", `/cbt/rooms/${cur.room.id}/seats/${encodeURIComponent(dlg.seat)}/back-in-service`, { fixedOn, note: note || null });
              if (r.ok) {
                setDlg(null);
                setToast(r.data.message ?? `${dlg.seat} back in service`);
                router.refresh();
              }
            }}
            footer={
              <>
                <Button type="button" variant="ghost" onClick={() => setDlg(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={act.busy === "fix"}>
                  Mark as fixed
                </Button>
              </>
            }
          >
            {act.error && !act.fields.fixedOn ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
            <TextField label="Fixed on" type="date" value={fixedOn} max={today()} onChange={(e) => setFixedOn(e.target.value)} error={act.fields.fixedOn} required />
            <TextArea label="What was done (optional)" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
            <p className="text-body text-ink-2">
              {cur.room.name} goes from {cur.room.workingSeats} to {cur.room.workingSeats + 1} working computers.
            </p>
          </Panel>

          <Panel
            open={dlg?.kind === "check"}
            onClose={() => setDlg(null)}
            title="Record a check"
            description={`${cur.room.name} · ${cur.room.computers} computers`}
            busy={act.busy === "check"}
            onSubmit={async () => {
              const r = await act.run<{ message: string }>("check", "POST", `/cbt/rooms/${cur.room.id}/checks`, allWorking === "yes" ? { checkedOn, allWorking: true } : { checkedOn, allWorking: false, faultySeats: newSeats, note: note || null });
              if (r.ok) {
                setDlg(null);
                setToast(r.data.message);
                router.refresh();
              }
            }}
            footer={
              <>
                <Button type="button" variant="ghost" onClick={() => setDlg(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={act.busy === "check"}>
                  Save check
                </Button>
              </>
            }
          >
            {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
            <TextField label="Date of the check" type="date" value={checkedOn} max={today()} onChange={(e) => setCheckedOn(e.target.value)} error={act.fields.checkedOn} required />
            <SelectField label="What did you find?" value={allWorking} onChange={(e) => setAllWorking(e.target.value)}>
              <option value="yes">All computers working</option>
              <option value="no">Some computers are faulty</option>
            </SelectField>
            {allWorking === "no" ? (
              <>
                <TextField label="Faulty computers (seat numbers)" placeholder={seatLabel(cur.room.letter, 11)} value={seats} onChange={(e) => setSeats(e.target.value)} error={act.fields.faultySeats} required hint="They are marked out of service." />
                <TextArea label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
              </>
            ) : null}
          </Panel>
        </>
      ) : null}
      {!canWrite ? <p className="text-body-sm text-ink-2">You can view this but not change it.</p> : null}
      {computerRooms.some((r) => r.faults.length) ? null : <p className="text-body-sm text-success-ink">{computerRooms.length ? <Badge tone="success">All computers working</Badge> : null}</p>}
    </div>
  );
}
