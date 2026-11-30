"use client";

// RS-11 the HOD approves a change · RS-11b the director signs off (applied at once) · RS-11c / RS-11d declined with a reason.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { Change } from "@/lib/types-b6";
import { gp } from "@/lib/b6";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";

export function ChangeDecision({ c, role }: { c: Change; role: string }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState<"yes" | "no" | null>(null);
  const [reason, setReason] = useState("");
  // The card may leave the list on the re-read (a status filter): the message goes in the address and the page shows it.
  const setDone = (msg: string) => {
    const u = new URL(window.location.href);
    u.searchParams.set("done", msg);
    router.replace(`${u.pathname}?${u.searchParams}`, { scroll: false });
  };
  const hod = role === "HOD" && c.status === "WAITING_HOD";
  const dir = role === "ODEL_DIRECTOR" && c.status === "WAITING_DIRECTOR";
  if (!hod && !dir) return null;
  const what = `${c.student.fullName} · ${c.course.code} ${c.part === "CA" ? "coursework" : "exam"} ${c.old.score ?? "—"} → ${c.new.score ?? "—"} (${c.old.total} ${c.old.grade} → ${c.new.total} ${c.new.grade})`;
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" onClick={() => { act.reset(); setOpen("no"); }}>
        Decline…
      </Button>
      <Button size="sm" leadingIcon="task_alt" onClick={() => { act.reset(); setOpen("yes"); }}>
        {hod ? "Approve" : "Sign off"}
      </Button>
      <Panel
        open={open === "yes"}
        onClose={() => setOpen(null)}
        width="sm"
        title={hod ? "Approve this change?" : "Sign off this change?"}
        description={what}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(null)}>
              Cancel
            </Button>
            <Button
              loading={act.busy === "y"}
              onClick={async () => {
                const r = await act.run<Change>("y", "POST", `/results/changes/${c.id}/${hod ? "approve" : "sign-off"}`);
                if (r.ok) {
                  setOpen(null);
                  setDone(
                    hod
                      ? "Approved · sent to the ODeL director to sign off"
                      : `Applied · ${c.student.fullName}'s GPA ${gp(r.data.effect?.gpaBefore)} → ${gp(r.data.effect?.gpaAfter)}, CGPA ${gp(r.data.effect?.cgpaBefore)} → ${gp(r.data.effect?.cgpaAfter)}. She was emailed; it waits for Senate to note it.`,
                  );
                }
              }}
            >
              {hod ? "Approve" : "Sign off and apply"}
            </Button>
          </>
        }
      >
        <p className="text-body text-ink-2">
          {hod
            ? "It then goes to the ODeL director to sign off."
            : "It applies at once: the score, her GPA and CGPA, an amended statement with a new code, an email to her and a portal update. Senate notes it later."}
        </p>
        {act.error ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      </Panel>
      <Panel
        open={open === "no"}
        onClose={() => setOpen(null)}
        width="md"
        title="Decline this change?"
        description={what}
        onSubmit={async () => {
          const r = await act.run("n", "POST", `/results/changes/${c.id}/decline`, { reason: reason.trim() });
          if (r.ok) {
            setOpen(null);
            setDone(dir ? `Declined · ${c.requestedBy} and the HOD are told why` : `Declined · ${c.requestedBy} is told why`);
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={act.busy === "n"}>
              Decline
            </Button>
          </>
        }
      >
        <p className="text-body text-ink-2">{dir ? "Declining closes the request; the lecturer and the HOD are told why. The published score stands." : "Declining closes the request; the lecturer is told why."}</p>
        <TextArea label="Why it is declined (the lecturer reads this)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} error={act.fields.reason} />
        {act.error && !act.fields.reason ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      </Panel>
    </div>
  );
}
