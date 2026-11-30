"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { Feature, SupportAccount, SupportView } from "@/lib/types-b10";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { Toast } from "@/components/b7/client-bits";

/** SA-07 one feature's switch; SA-07b the confirm dialog asks the reason (it goes on the university's audit trail). */
export function FeatureSwitch({ tenantId, university, f }: { tenantId: string; university: string; f: Feature }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const turnOn = !f.enabled;
  return (
    <>
      <Toast text={toast} onClose={() => setToast(null)} />
      <button
        type="button"
        role="switch"
        aria-checked={f.enabled}
        aria-label={`${f.label} for ${university}`}
        disabled={!f.available}
        onClick={() => { act.reset(); setReason(""); setOpen(true); }}
        className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${f.enabled ? "bg-brand" : "bg-line-strong"}`}
      >
        <span className={`inline-block size-6 rounded-full bg-white shadow transition-transform ${f.enabled ? "translate-x-7" : "translate-x-1"}`} />
      </button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        width="sm"
        title={`Turn ${turnOn ? "on" : "off"} ${f.label.toLowerCase()} for ${university}?`}
        description={turnOn ? "Its staff and students can use it again at once." : "Its staff and students see a plain message wherever they reach it: switched off for the university, ask the ODeL office. Nothing is deleted."}
        busy={!!act.busy}
        onSubmit={async () => {
          const r = await act.run<Feature>("save", "PUT", `/platform/tenants/${tenantId}/features/${f.key}`, { enabled: turnOn, reason });
          if (r.ok) {
            setOpen(false);
            setToast(`${f.label} switched ${turnOn ? "on" : "off"} · logged`);
            router.refresh();
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={turnOn ? "primary" : "danger"} loading={act.busy === "save"}>
              {turnOn ? "Switch on" : "Switch off"}
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not saved. Try again."} /> : null}
        <TextArea label="Reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} error={act.fields.reason} hint="At least 5 characters. Kept on the university's audit trail." />
      </Panel>
    </>
  );
}

/** SA-06 "Check now": asks every service at once. */
export function CheckNow() {
  const router = useRouter();
  const act = useAction();
  return (
    <span className="flex flex-col items-start gap-1">
      <Button
        variant="secondary"
        leadingIcon="refresh"
        loading={act.busy === "check"}
        onClick={async () => {
          const r = await act.run("check", "POST", "/platform/health/check");
          if (r.ok) router.refresh();
        }}
      >
        Check now
      </Button>
      {act.error ? <span className="text-body-sm text-danger">{act.error.message ?? "We could not check now. Try again in a minute."}</span> : null}
    </span>
  );
}

/** SA-08b start a support view: a reason, the ticket and how long (5 to 30 minutes). */
export function StartSupportView({ account }: { account: SupportAccount }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ reason: "", ticket: "", minutes: "30" });
  return (
    <>
      <Button size="sm" variant="secondary" leadingIcon="visibility" onClick={() => { act.reset(); setF({ reason: "", ticket: "", minutes: "30" }); setOpen(true); }}>
        View account
      </Button>
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title={`Support view of ${account.fullName}`}
        description={`${account.university.name} · read-only · every view is logged on the university's audit trail.`}
        busy={!!act.busy}
        onSubmit={async () => {
          const r = await act.run<SupportView>("start", "POST", "/platform/support-views", { userId: account.id, reason: f.reason, ticket: f.ticket, minutes: Number(f.minutes) });
          if (r.ok) router.push(`/support/${r.data.id}`);
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "start"}>
              Start the view
            </Button>
          </>
        }
      >
        {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "Not started. Try again."} /> : null}
        <TextArea label="Why do you need to look?" rows={3} placeholder="Adeola cannot see her MTH 202 review result" value={f.reason} onChange={(e) => setF((x) => ({ ...x, reason: e.target.value }))} error={act.fields.reason} hint="At least 10 characters." />
        <TextField label="Linked ticket (required)" placeholder="TK-2047" value={f.ticket} onChange={(e) => setF((x) => ({ ...x, ticket: e.target.value }))} error={act.fields.ticket} />
        <SelectField label="For how long" value={f.minutes} onChange={(e) => setF((x) => ({ ...x, minutes: e.target.value }))}>
          {["30", "20", "15", "10", "5"].map((m) => (
            <option key={m} value={m}>{`${m} minutes`}</option>
          ))}
        </SelectField>
      </Panel>
    </>
  );
}

/** SA-08c the read-only banner with the minutes left, and End view. At zero the page reloads into SA-08d. */
export function SupportBanner({ view }: { view: SupportView }) {
  const router = useRouter();
  const act = useAction();
  const endsAt = Date.parse(view.banner?.endsAt ?? view.expiresAt);
  const [left, setLeft] = useState(() => Math.max(0, endsAt - Date.now()));
  useEffect(() => {
    const t = window.setInterval(() => {
      const l = Math.max(0, endsAt - Date.now());
      setLeft(l);
      if (l === 0) {
        window.clearInterval(t);
        router.refresh();
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [endsAt, router]);
  const mins = Math.floor(left / 60_000);
  const secs = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");
  return (
    <div role="status" className="sticky top-0 z-10 flex flex-col gap-2 rounded-lg bg-inverse px-4 py-3 text-white sm:flex-row sm:items-center">
      <span className="flex-1 text-body">{view.banner?.text ?? `Support view · read-only · every view is logged`}</span>
      <span className="font-mono text-h4" aria-label={`${mins} minutes left`} suppressHydrationWarning>{`${mins}:${secs} left`}</span>
      <Button
        variant="accent"
        size="sm"
        leadingIcon="logout"
        loading={act.busy === "end"}
        onClick={async () => {
          const r = await act.run("end", "POST", `/platform/support-views/${view.id}/end`);
          if (r.ok) router.push(`/support?ended=${encodeURIComponent(view.account?.fullName ?? "")}`);
        }}
      >
        End view
      </Button>
    </div>
  );
}
