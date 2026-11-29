"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { CoordinatorCheck } from "@/lib/types-b1";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

/**
 * Centre coordinators: each centre has one; one person may run several, with a warning. Asked before a save from the
 * Centres page, Staffing (GET …/centres/{id}/check) and People & roles → Edit roles (POST …/coordinators/check).
 * `request` null = nothing to check (no one picked, or nothing changed).
 */
export function useCoordinatorCheck(request: { method: "GET"; path: string } | { method: "POST"; path: string; body: unknown } | null) {
  const [answer, setAnswer] = useState<{ key: string; check: CoordinatorCheck | null } | null>(null);
  const key = request ? `${request.method} ${request.path} ${"body" in request ? JSON.stringify(request.body) : ""}` : "";
  useEffect(() => {
    if (!request) return;
    let alive = true;
    const go = request.method === "GET" ? api<CoordinatorCheck>("GET", request.path) : api<CoordinatorCheck>("POST", request.path, request.body);
    go.then((r) => {
      if (alive) setAnswer({ key, check: r.ok ? r.data : null });
    });
    return () => {
      alive = false;
    };
    // The key stands for the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // Only the answer to the current question (an older one may still be on its way).
  return request && answer?.key === key ? answer.check : null;
}

/** Under the picker: who loses a centre, and the warning when the person will run more than one. */
export function CoordinatorNotes({ check, verb = "Saving" }: { check: CoordinatorCheck | null; verb?: string }) {
  if (!check) return null;
  return (
    <>
      {check.replacements.map((r) => (
        <Banner key={r.centre.id} tone="warning" title={`${r.current.fullName} coordinates ${r.centre.name} now`}>
          {verb} makes the new coordinator the only one for {r.centre.name}. {r.current.fullName} loses access to its students and requests.
        </Banner>
      ))}
      {check.warning ? <Banner tone="info" title={check.warning}>Coordinators see each of their centres&apos; requests and students, and can switch between them.</Banner> : null}
    </>
  );
}

/** "Lagos (Ikeja) Study Centre's coordinator is Mr X. Replace him with Mrs Bisi Ade?" before the save goes through. */
export function ReplaceCoordinatorDialog({
  check,
  open,
  busy,
  error,
  confirmLabel = "Replace",
  onCancel,
  onConfirm,
}: {
  check: CoordinatorCheck | null;
  open: boolean;
  busy: boolean;
  confirmLabel?: string;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const reps = check?.replacements ?? [];
  // Mounted only while asking: a closed dialog's title and error would still match the page's labels and texts.
  if (!open) return null;
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      alert
      icon="swap_horiz"
      iconClassName="text-warning"
      title={reps.length > 1 ? "Replace these coordinators?" : "Replace the coordinator?"}
      actions={
        <>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {reps.map((r) => (
        <p key={r.centre.id}>{r.question}</p>
      ))}
      {check?.warning ? <p className="mt-2">{check.warning}</p> : null}
      {error ? <p className="mt-3 text-danger" role="alert">{error}</p> : null}
    </Dialog>
  );
}

// The same words as the API (CoordinatorRules): "him"/"her"/"them" and "He"/"She"/"They" from the title in a name.
const gender = (name: string) => {
  const t = name.trim().split(/\s+/)[0]?.toLowerCase().replace(/\./g, "") ?? "";
  return ["mr", "sir", "master"].includes(t) ? "m" : ["mrs", "ms", "miss", "madam", "lady"].includes(t) ? "f" : "?";
};
const objectOf = (name: string) => ({ m: "him", f: "her" })[gender(name) as "m" | "f"] ?? "them";
const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * People & roles → Invite: the check for someone who has no account yet. The API's checks need the person's id, so the
 * form asks the same question from the centres it already has (GET /academic/centres gives each centre's coordinator in
 * the current session, the session the invitation assigns). A new person coordinates nowhere else, so there is no "already
 * coordinates" warning; picking two or more centres says "… will coordinate both …", as the API does. Null when no centre
 * is picked.
 */
export function inviteCoordinatorCheck(fullName: string, centres: { id: string; label: string; coordinator?: { id: string; fullName: string } | null }[]): CoordinatorCheck | null {
  if (!centres.length) return null;
  const name = fullName.trim() || "the new coordinator";
  const replacements = centres
    .filter((c) => c.coordinator)
    .map((c) => {
      const cur = c.coordinator!;
      return {
        centre: { id: c.id, name: c.label, code: "" },
        current: { id: cur.id, fullName: cur.fullName },
        question: `${c.label}'s coordinator is ${cur.fullName}. Replace ${objectOf(cur.fullName)} with ${name}?`,
      };
    });
  const n = centres.length;
  const who = fullName.trim() || "They";
  const warning = n < 2 ? null : `${who} will coordinate ${n === 2 ? "both " : `all ${n}: `}${and(centres.map((c) => c.label))}.`;
  return { replacements, warning, alsoCoordinates: [], centres: n };
}

/** Whether a save needs the replace question first. */
export const needsReplaceConfirm = (c: CoordinatorCheck | null) => !!c && c.replacements.length > 0;
