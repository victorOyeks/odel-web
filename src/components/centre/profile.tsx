"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { ChangeRequest } from "@/lib/types-b7";
import { Toast } from "@/components/b7/client-bits";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

const FIELDS = [
  { value: "OPENING_HOURS", label: "Opening hours", placeholder: "Mon–Sat 8:00 am – 7:00 pm" },
  { value: "PHONE", label: "Phone", placeholder: "0803 412 7712" },
  { value: "POWER_BACKUP", label: "Power backup", placeholder: "Generator, 20 kVA and solar" },
] as const;

/** CD-07b ask the ODeL office to change the opening hours, phone or power backup. */
export function RequestChange({ centreId, current }: { centreId: string; current: Record<string, string | null | undefined> }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<string>("OPENING_HOURS");
  const [proposed, setProposed] = useState("");
  const [reason, setReason] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const meta = FIELDS.find((f) => f.value === field)!;
  return (
    <>
      <Button leadingIcon="edit" onClick={() => { act.reset(); setProposed(""); setReason(""); setOpen(true); }}>
        Request a change
      </Button>
      <Toast text={toast} onClose={() => setToast(null)} />
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title="Request a change"
        description="The ODeL office approves the change. You will see the result here."
        busy={act.busy === "req"}
        onSubmit={async () => {
          const r = await act.run<ChangeRequest>("req", "POST", `/centre/centres/${centreId}/change-requests`, { field, proposed, reason: reason || null });
          if (r.ok) {
            setOpen(false);
            setToast(`Request sent · ${r.data.fieldLabel} · waiting for the ODeL office`);
            router.refresh();
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "req"}>
              Send request
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not sent. Try again."} /> : null}
        <SelectField label="What should change?" value={field} onChange={(e) => setField(e.target.value)} error={act.fields.field}>
          {FIELDS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </SelectField>
        <p className="text-body text-ink-2">Now: {current[field] || "not set"}</p>
        <TextField label="New value" placeholder={meta.placeholder} value={proposed} onChange={(e) => setProposed(e.target.value)} error={act.fields.proposed} required />
        <TextArea label="Why (optional)" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
      </Panel>
    </>
  );
}

/** CD-07c a request's banner with Withdraw for the person who asked (or the ODeL admin). */
export function RequestRow({ r, canWithdraw }: { r: ChangeRequest; canWithdraw: boolean }) {
  const router = useRouter();
  const act = useAction();
  const tone = r.status === "PENDING" ? "info" : r.status === "APPROVED" ? "success" : r.status === "DECLINED" ? "danger" : "neutral";
  return (
    <li className="flex flex-col gap-2 rounded-md border border-line p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={tone}>{r.status === "PENDING" ? "Waiting" : r.status === "APPROVED" ? "Approved" : r.status === "DECLINED" ? "Declined" : "Withdrawn"}</Badge>
          <span className="text-label-lg text-ink">{r.banner ?? r.fieldLabel}</span>
        </span>
        <span className="text-body text-ink-2">
          {r.current ? `${r.current} → ` : ""}
          <span className="font-semibold text-ink">{r.proposed}</span>
          {r.reason ? ` · “${r.reason}”` : ""}
        </span>
        {act.error ? <span className="text-body-sm text-danger">{act.error.message}</span> : null}
      </div>
      {r.status === "PENDING" && canWithdraw ? (
        <Button
          variant="ghost"
          size="sm"
          loading={act.busy === "w"}
          onClick={async () => {
            const x = await act.run("w", "POST", `/centre/change-requests/${r.id}/withdraw`);
            if (x.ok) router.refresh();
          }}
        >
          Withdraw
        </Button>
      ) : null}
    </li>
  );
}
