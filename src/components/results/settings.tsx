"use client";

// The university's approval order (ODeL admin): 1–4 steps, Senate last when present; refused while sheets are in the chain.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "@/lib/use-action";
import type { ResultsSettings, StepKind } from "@/lib/types-b6";
import { STEP_LABEL } from "@/lib/b6";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/fields";

const ORDER: StepKind[] = ["HOD", "FACULTY_BOARD", "DIRECTOR", "SENATE"];

export function ApprovalOrder({ s, canEdit }: { s: ResultsSettings; canEdit: boolean }) {
  const router = useRouter();
  const act = useAction();
  const [steps, setSteps] = useState<StepKind[]>(s.steps.map((x) => x.kind));
  const [done, setDone] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-col gap-2">
        <li className="flex items-center gap-3 rounded-md bg-subtle p-3 text-body text-ink">
          <span className="flex size-8 items-center justify-center rounded-full bg-surface font-mono">0</span>The lecturer submits
        </li>
        {ORDER.map((k) => (
          <li key={k} className="rounded-md border border-line px-3">
            <Checkbox
              label={STEP_LABEL[k]}
              hint={k === "SENATE" ? "Recorded by the Registry (or the ODeL admin) with the minute reference; always last." : k === "FACULTY_BOARD" ? "The dean of the course's faculty." : k === "DIRECTOR" ? "The ODeL director." : "The head of the course's department."}
              checked={steps.includes(k)}
              disabled={!canEdit}
              onChange={(e) => setSteps((xs) => ORDER.filter((o) => (o === k ? e.target.checked : xs.includes(o))))}
            />
          </li>
        ))}
      </ol>
      <p className="text-body text-ink-2">{`Publisher: the ODeL director · Senate recorders: Registry, ODeL admin · portal: ${s.portalMode === "csv" ? "CSV file per batch" : s.portalMode === "fake" ? "test portal" : "portal API"}`}</p>
      {done ? <Banner tone="success" title={done} /> : null}
      {act.error ? <Banner tone="danger" title={act.fields.steps ?? act.error.message ?? "That did not save. Try again."} /> : null}
      {canEdit ? (
        <div>
          <Button
            loading={act.busy === "s"}
            onClick={async () => {
              const r = await act.run<ResultsSettings>("s", "PUT", "/results/settings", { steps });
              if (r.ok) {
                setDone(`Saved · ${r.data.steps.map((x) => x.label).join(" → ")}`);
                router.refresh();
              }
            }}
          >
            Save the order
          </Button>
        </div>
      ) : null}
    </div>
  );
}
