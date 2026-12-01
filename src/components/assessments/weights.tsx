"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { marks } from "@/lib/b8";
import { useAction } from "@/lib/use-action";
import type { CourseView } from "@/lib/types-b8";
import { Toast } from "@/components/b7/client-bits";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";

/** AB-06 coursework weighting: "Counts for" per published assessment, a live total; AB-06b the error with the field outlined. */
export function WeightsForm({ c }: { c: CourseView }) {
  const router = useRouter();
  const act = useAction();
  const items = c.items.filter((a) => a.state !== "DRAFT");
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(items.map((a) => [a.id, a.weight != null ? String(a.weight) : "0"])));
  const [toast, setToast] = useState<string | null>(null);
  const canEdit = c.myRole === "LECTURER";
  const total = Math.round(items.reduce((s, a) => s + (Number(values[a.id]) || 0), 0) * 100) / 100;
  const ok = total === c.caTotal;

  async function save() {
    const r = await act.run<CourseView>("save", "PUT", `/assessments/courses/${c.course.id}/weights`, { items: items.map((a) => ({ assessmentId: a.id, weight: Number(values[a.id]) || 0 })) });
    if (r.ok) {
      setToast(`Weighting saved · coursework adds up to ${c.caTotal}`);
      router.refresh();
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Toast text={toast} onClose={() => setToast(null)} />
      <p className="text-body text-ink-2">{`Coursework is ${c.caTotal} of 100 (the course's grading rules). Each mark counts as mark ÷ total × weight. Drafts get a weight once published.`}</p>
      {act.error ? <Banner tone="danger" title={act.error.message} /> : null}
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Coursework weighting</caption>
          <thead className="bg-subtle text-label-sm text-ink-2">
            <tr>
              <th scope="col" className="h-10 px-4 font-semibold">Assessment</th>
              <th scope="col" className="h-10 px-4 font-semibold">Marked out of</th>
              <th scope="col" className="h-10 px-4 font-semibold">{`Counts for (of ${c.caTotal})`}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id} className="border-t border-line">
                <th scope="row" className="px-4 py-2 text-body font-semibold text-ink">{a.title}</th>
                <td className="px-4 font-mono text-body">{marks(a.totalMarks)}</td>
                <td className="px-4 py-2">
                  <input
                    aria-label={`Counts for: ${a.title}`}
                    inputMode="decimal"
                    disabled={!canEdit}
                    value={values[a.id] ?? ""}
                    onChange={(e) => setValues({ ...values, [a.id]: e.target.value.replace(/[^0-9.]/g, "") })}
                    aria-invalid={act.fields[a.id] ? true : undefined}
                    className={`h-12 w-24 rounded-md bg-surface px-3 font-mono text-body-lg outline-none focus:outline-2 focus:outline-focus md:h-10 ${act.fields[a.id] ? "border-2 border-danger-line" : "border border-line-strong"}`}
                  />
                  {act.fields[a.id] ? <span className="ml-2 text-body-sm text-danger">{act.fields[a.id]}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line bg-subtle">
              <th scope="row" colSpan={2} className="px-4 py-3 text-label text-ink">Total</th>
              <td className={`px-4 font-mono text-label ${ok ? "text-success-ink" : "text-danger"}`} role="status">{`${marks(total)} of ${c.caTotal}${ok ? " ✓" : ""}`}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {canEdit ? (
        <div className="flex justify-end">
          <Button type="submit" loading={act.busy === "save"}>
            Save weighting
          </Button>
        </div>
      ) : null}
    </form>
  );
}
