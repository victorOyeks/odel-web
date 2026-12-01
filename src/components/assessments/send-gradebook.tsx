"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import { Toast } from "@/components/b7/client-bits";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

/** MK-07 send every student's CA to the B6 score sheet ("From assessments"); MK-06d "Send 1 change" after a remark. */
export function SendGradebook({ courseId, courseCode, total, changes, sentBefore }: { courseId: string; courseCode: string; total: number; changes: number; sentBefore: boolean }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  async function send() {
    const r = await act.run<{ applied: number; skipped: number }>("send", "POST", `/assessments/courses/${courseId}/gradebook/send`);
    setOpen(false);
    if (r.ok) {
      setToast(`Sent to the ${courseCode} score sheet · ${r.data.applied} students${r.data.skipped ? ` · ${r.data.skipped} not on the sheet` : ""}`);
      router.refresh();
    }
  }

  const label = sentBefore ? (changes ? `Send ${changes} change${changes === 1 ? "" : "s"}` : "Send again") : "Send to the score sheet";
  return (
    <>
      <Button leadingIcon="send" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <div className="basis-full empty:hidden">
        <Toast text={toast} onClose={() => setToast(null)} />
        {act.error ? <Banner tone="danger" title={act.error.message} /> : null}
      </div>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        icon="send"
        iconClassName="text-brand"
        title={`Send coursework to the ${courseCode} score sheet?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={act.busy === "send"} onClick={send}>
              Send
            </Button>
          </>
        }
      >
        {`Each student's CA (${total} students) goes onto the score sheet as "From assessments". Nobody retypes it there. You can still change a mark here and send again until the sheet is submitted.`}
      </Dialog>
    </>
  );
}
