"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { ChangeRequest } from "@/lib/types-b7";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";

/** W-14b: the ODeL admin approves (applied at once) or declines (with a reason) a centre profile change request. */
export function DecideRequest({ r }: { r: ChangeRequest }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [done, setDone] = useState<string | null>(null);
  if (done) return <span role="status" className="text-body-sm text-success-ink">{done}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        loading={act.busy === "ok"}
        onClick={async () => {
          const x = await act.run<ChangeRequest>("ok", "POST", `/centre/change-requests/${r.id}/approve`);
          if (x.ok) {
            setDone(`Approved · ${r.fieldLabel} is now ${r.proposed}`);
            router.replace(`/staff/centres/change-requests?done=${encodeURIComponent(`Approved · ${r.centre?.name ?? ""} · ${r.fieldLabel} is now ${r.proposed}`)}`, { scroll: false });
          }
        }}
      >
        Approve
      </Button>
      <Button size="sm" variant="secondary" onClick={() => { act.reset(); setOpen(true); }}>
        Decline
      </Button>
      {act.error && !open ? <span className="text-body-sm text-danger">{act.error.message}</span> : null}
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title={`Decline · ${r.fieldLabel}`}
        description={`${r.centre?.name ?? ""}: ${r.current ?? "not set"} → ${r.proposed}`}
        busy={act.busy === "no"}
        onSubmit={async () => {
          const x = await act.run<ChangeRequest>("no", "POST", `/centre/change-requests/${r.id}/decline`, { reason });
          if (x.ok) {
            setOpen(false);
            setDone("Declined · the coordinator is told why");
            router.replace(`/staff/centres/change-requests?done=${encodeURIComponent(`Declined · ${r.centre?.name ?? ""} · the coordinator is told why`)}`, { scroll: false });
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={act.busy === "no"}>
              Decline
            </Button>
          </>
        }
      >
        {act.error && !act.fields.reason ? <Banner tone="danger" title={act.error.message ?? "Not saved."} /> : null}
        <TextArea label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} rows={3} required hint="The coordinator sees this." />
      </Panel>
    </span>
  );
}
