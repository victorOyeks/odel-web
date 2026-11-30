"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { CentreNote } from "@/lib/types-b7";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";

/** CD-03b: add a note about a student (seen by the centre's coordinator, the ODeL office and the director; never by the student). */
export function AddNote({ centreId, studentId, name }: { centreId: string; studentId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [done, setDone] = useState(false);
  const act = useAction();
  return (
    <>
      <Button variant="secondary" size="sm" leadingIcon="edit_note" onClick={() => { act.reset(); setOpen(true); }}>
        Add a note
      </Button>
      {done ? <span role="status" className="text-body-sm text-success-ink">Note added</span> : null}
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title={`Add a note about ${name}`}
        description="Notes are for the centre's coordinator, the ODeL office and the director. The student never sees them."
        busy={act.busy === "note"}
        onSubmit={async () => {
          const r = await act.run<CentreNote>("note", "POST", `/centre/centres/${centreId}/students/${studentId}/notes`, { body: text });
          if (r.ok) {
            setOpen(false);
            setText("");
            setDone(true);
            router.refresh();
          }
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={act.busy === "note"}>
              Save note
            </Button>
          </>
        }
      >
        {act.error && !act.fields.body ? <Banner tone="danger" title={act.error.message ?? "The note was not saved. Try again."} /> : null}
        <TextArea label="Note" value={text} onChange={(e) => setText(e.target.value)} error={act.fields.body} maxLength={2000} rows={5} required hint={`${text.length} of 2,000 characters`} />
      </Panel>
    </>
  );
}
