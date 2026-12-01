"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { ReleaseResult } from "@/lib/types-b8";
import { Toast } from "@/components/b7/client-bits";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

/** MK-01c "Release marks": a preview first (who is told, who waits on hold, who is not marked), then confirm. */
export function ReleaseMarks({ assessmentId }: { assessmentId: string }) {
  const router = useRouter();
  const act = useAction();
  const [preview, setPreview] = useState<ReleaseResult | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function look() {
    const r = await act.run<ReleaseResult>("preview", "POST", `/assessments/${assessmentId}/release`, { confirm: false });
    if (r.ok) setPreview(r.data);
  }
  async function release() {
    const r = await act.run<ReleaseResult>("release", "POST", `/assessments/${assessmentId}/release`, { confirm: true });
    if (r.ok) {
      setPreview(null);
      setToast(`Marks released · ${r.data.released ?? 0} student${r.data.released === 1 ? "" : "s"} told${r.data.onHold ? ` · ${r.data.onHold} on hold wait` : ""}`);
      router.refresh();
    }
  }

  const n = preview?.willRelease ?? 0;
  return (
    <>
      <Button leadingIcon="send" onClick={look} loading={act.busy === "preview"}>
        Release marks
      </Button>
      <div className="basis-full empty:hidden">
        <Toast text={toast} onClose={() => setToast(null)} />
        {act.error && !preview ? <Banner tone="danger" title={act.error.message} /> : null}
      </div>
      <Dialog
        open={!!preview}
        onClose={() => setPreview(null)}
        icon="send"
        iconClassName="text-brand"
        title={n ? `Release ${n} mark${n === 1 ? "" : "s"}?` : "Nothing new to release"}
        actions={
          n ? (
            <>
              <Button variant="ghost" onClick={() => setPreview(null)}>
                Cancel
              </Button>
              <Button loading={act.busy === "release"} onClick={release}>
                Release and tell students
              </Button>
            </>
          ) : (
            <Button onClick={() => setPreview(null)}>Close</Button>
          )
        }
      >
        <div className="flex flex-col gap-1 text-left">
          {n ? <p>{`${n} student${n === 1 ? " sees" : "s see"} their mark and feedback, by email and in the app.`}</p> : <p>Every marked submission has already been released.</p>}
          {preview?.onHold ? <p className="font-semibold text-warning-ink">{`${preview.onHold} on hold for originality wait until you clear them.`}</p> : null}
          {preview?.notMarked ? <p>{`${preview.notMarked} not marked yet: release again once they are.`}</p> : null}
          {act.error ? <p className="text-danger">{act.error.message}</p> : null}
        </div>
      </Dialog>
    </>
  );
}
