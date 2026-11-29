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
export function CoordinatorNotes({ check }: { check: CoordinatorCheck | null }) {
  if (!check) return null;
  return (
    <>
      {check.replacements.map((r) => (
        <Banner key={r.centre.id} tone="warning" title={`${r.current.fullName} coordinates ${r.centre.name} now`}>
          Saving makes the new coordinator the only one for {r.centre.name}. {r.current.fullName} loses access to its students and requests.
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
  onCancel,
  onConfirm,
}: {
  check: CoordinatorCheck | null;
  open: boolean;
  busy: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const reps = check?.replacements ?? [];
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
            Replace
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

/** Whether a save needs the replace question first. */
export const needsReplaceConfirm = (c: CoordinatorCheck | null) => !!c && c.replacements.length > 0;
