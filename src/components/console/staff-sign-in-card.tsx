"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { staffSignInHow, staffSignInLabel } from "@/lib/staff-sign-in";
import type { StaffSignIn } from "@/lib/types";
import { MethodMark, StaffSignInChoice } from "./staff-sign-in-choice";

/**
 * SA-01b: how this university's staff sign in, and changing it. Staff keep their accounts (they are tied to the work
 * email), their authenticator and backup codes; only the first step on the sign-in page changes. The change is audited.
 */
export function StaffSignInCard({ tenantId, universityName, method, domain }: { tenantId: string; universityName: string; method: StaffSignIn; domain: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState<StaffSignIn>(method);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  async function save() {
    setBusy(true);
    const r = await api("PATCH", `/platform/tenants/${tenantId}`, { staffSignIn: choice });
    setBusy(false);
    setConfirming(false);
    if (r.ok) {
      setEditing(false);
      setMessage({ tone: "success", text: `Saved. ${universityName} staff now see “${staffSignInHow(choice)}” on the sign-in page.` });
      router.refresh();
    } else {
      setMessage({ tone: "danger", text: r.error.fields?.staffSignIn ?? r.error.message ?? "We could not save the change. Try again." });
    }
  }

  return (
    <section aria-labelledby="staff-sign-in" className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="staff-sign-in" className="text-label-lg text-ink">
          Staff sign-in
        </h2>
        {!editing ? (
          <Button
            variant="secondary"
            size="sm"
            leadingIcon="edit"
            onClick={() => {
              setChoice(method);
              setMessage(null);
              setEditing(true);
            }}
          >
            Change
          </Button>
        ) : null}
      </div>
      {message ? <Banner tone={message.tone} title={message.text} /> : null}
      {!editing ? (
        <div className="flex items-start gap-3">
          <span className="mt-0.5">
            <MethodMark method={method} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-label text-ink">{staffSignInLabel(method)}</p>
            <p className="text-body-sm text-ink-2">
              {staffSignInHow(method).replace(/^Sign in/, "Staff sign in").replace(" your ", " their ")} on{" "}
              <span className="font-semibold text-ink">@{domain}</span>, then the 6-digit code from an authenticator app.
            </p>
          </div>
        </div>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (choice === method) setEditing(false);
            else setConfirming(true);
          }}
        >
          <StaffSignInChoice value={choice} onChange={setChoice} legend="How staff prove who they are" hint={`Staff emails stay on @${domain}. The authenticator two-step stays on for every method.`} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit">Save</Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        icon="swap_horiz"
        iconClassName="text-brand"
        title={`Change to ${staffSignInLabel(choice)}?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Keep {staffSignInLabel(method)}
            </Button>
            <Button onClick={save} loading={busy}>
              Change sign-in
            </Button>
          </>
        }
      >
        {universityName} staff keep their accounts, roles and authenticator. From now on the sign-in page asks them to{" "}
        {staffSignInHow(choice).replace(/^Sign in/, "sign in").replace(" your ", " their ")}. Tell them before you change it.
      </Dialog>
    </section>
  );
}
