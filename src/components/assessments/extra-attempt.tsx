"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { fromLocalInput, toLocalInput } from "@/lib/b8";
import { useAction } from "@/lib/use-action";
import type { StudentRef } from "@/lib/types-b8";
import { Toast } from "@/components/b7/client-bits";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

/** AB-07b give one student another attempt: reason and her own closing time; she is told by email and in the app. */
export function ExtraAttempt({ assessmentId, student }: { assessmentId: string; student: StudentRef }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [closesAt, setClosesAt] = useState(() => toLocalInput(new Date(Date.now() + 3 * 86_400_000).toISOString()).slice(0, 11) + "23:59");
  const [toast, setToast] = useState<string | null>(null);

  async function give() {
    const r = await act.run<{ attemptLimit: number }>("give", "POST", `/assessments/${assessmentId}/extra-attempts`, { studentId: student.id, reason, closesAt: fromLocalInput(closesAt) });
    if (r.ok) {
      setOpen(false);
      setToast(`Attempt given · ${student.fullName} has been told`);
      router.refresh();
    }
  }

  return (
    <>
      <Toast text={toast} onClose={() => setToast(null)} />
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label={`Give ${student.fullName} another attempt`}>
        Give another attempt
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title="Give another attempt"
        description={`${student.fullName} · ${student.matricNumber}${student.centreName ? ` · ${student.centreName}` : ""}`}
        onSubmit={give}
        busy={act.busy === "give"}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "give"}>
              Give attempt
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message} /> : null}
        <TextArea label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} hint="She sees this in the message." />
        <TextField label="She can take it until" type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} error={act.fields.closesAt} hint="Lagos time. Everyone else keeps the quiz's own closing time." />
        <p className="text-body-sm text-ink-2">She is told by email and in the app.</p>
      </Panel>
    </>
  );
}
