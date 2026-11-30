"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import { qs } from "@/lib/b7";
import type { ReportPreview, ReportType } from "@/lib/types-b7";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/fields";
import { DownloadButton, Toast, Updated } from "./client-bits";

const GROUP_LABEL: Record<string, string> = { CENTRE: "Centre", PROGRAMME: "Programme", LEVEL: "Level", COURSE: "Course" };

/** DR-04 / MG-02 / CD-09 reports: choose the report and how to group it, Show report (a preview, 200 rows at most), then Excel or PDF. */
export function Reports({ types, centres, programmes, fixedCentreId, initialType }: { types: ReportType[]; centres: { id: string; name: string }[]; programmes: { id: string; name: string }[]; fixedCentreId?: string; initialType?: string }) {
  const [type, setType] = useState(initialType && types.some((t) => t.type === initialType) ? initialType : types[0]?.type ?? "");
  const t = types.find((x) => x.type === type);
  const [groupBy, setGroupBy] = useState(t?.groupBy?.[0] ?? "");
  const [centreId, setCentreId] = useState(fixedCentreId ?? "");
  const [programmeId, setProgrammeId] = useState("");
  const [level, setLevel] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<ReportPreview | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const filters = t?.filters ?? [];
  const query = { groupBy: t?.groupBy?.length ? groupBy || t.groupBy[0] : null, centreId: filters.includes("centreId") || fixedCentreId ? centreId : null, programmeId: filters.includes("programmeId") ? programmeId : null, level: filters.includes("level") ? level : null };
  const pick = (v: string) => {
    setType(v);
    setGroupBy(types.find((x) => x.type === v)?.groupBy?.[0] ?? "");
    setPreview(null);
    setErr(null);
  };
  return (
    <div className="flex flex-col gap-4">
      <Toast text={toast} onClose={() => setToast(null)} />
      <section className="grid gap-3 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-4">
        <SelectField label="Report" value={type} onChange={(e) => pick(e.target.value)}>
          {types.map((x) => (
            <option key={x.type} value={x.type}>
              {x.label}
            </option>
          ))}
        </SelectField>
        {t?.groupBy?.length ? (
          <SelectField label="Group by" value={groupBy} onChange={(e) => { setGroupBy(e.target.value); setPreview(null); }}>
            {t.groupBy.map((g) => (
              <option key={g} value={g}>
                {GROUP_LABEL[g] ?? g}
              </option>
            ))}
          </SelectField>
        ) : null}
        {filters.includes("centreId") && !fixedCentreId ? (
          <SelectField label="Centre" value={centreId} onChange={(e) => { setCentreId(e.target.value); setPreview(null); }}>
            <option value="">All centres</option>
            {centres.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        ) : null}
        {filters.includes("programmeId") ? (
          <SelectField label="Programme" value={programmeId} onChange={(e) => { setProgrammeId(e.target.value); setPreview(null); }}>
            <option value="">All programmes</option>
            {programmes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
        ) : null}
        {filters.includes("level") ? (
          <SelectField label="Level" value={level} onChange={(e) => { setLevel(e.target.value); setPreview(null); }}>
            <option value="">All levels</option>
            {[100, 200, 300, 400].map((l) => (
              <option key={l} value={String(l)}>
                {l} level
              </option>
            ))}
          </SelectField>
        ) : null}
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-4">
          <Button
            leadingIcon="visibility"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              setErr(null);
              const r = await api<ReportPreview>("GET", `/reporting/reports/${type}${qs(query)}`);
              setBusy(false);
              if (r.ok) setPreview(r.data);
              else setErr(r.error.message ?? "We could not make the report. Try again in a minute.");
            }}
          >
            Show report
          </Button>
          <DownloadButton path={`/reporting/reports/${type}/download${qs({ ...query, format: "xlsx" })}`} label="Download Excel" onDone={setToast} />
          <DownloadButton path={`/reporting/reports/${type}/download${qs({ ...query, format: "pdf" })}`} label="Download PDF" icon="picture_as_pdf" onDone={setToast} />
        </div>
      </section>
      {err ? <Banner tone="danger" title={err} /> : null}
      {preview ? (
        <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6" aria-label="Report preview">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="min-w-0 flex-1 text-h4 text-ink">{preview.title}</h2>
            <Updated computedAt={preview.computedAt} />
          </div>
          {preview.rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">{preview.title}</caption>
                <thead className="bg-subtle text-label-sm text-ink-2">
                  <tr>
                    {preview.columns.map((c, i) => (
                      <th key={c.key} scope="col" className={`h-10 px-3 font-semibold ${i ? "text-right" : ""}`}>
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r, ri) => (
                    <tr key={ri} className="border-t border-line">
                      {r.map((v, i) => (
                        <td key={i} className={`h-10 px-3 text-body ${i ? "text-right font-mono tabular-nums" : "text-ink"}`}>
                          {v ?? "–"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {preview.totals ? (
                  <tfoot>
                    <tr className="border-t-2 border-line-strong font-semibold">
                      {preview.totals.map((v, i) => (
                        <td key={i} className={`h-10 px-3 text-body ${i ? "text-right font-mono tabular-nums" : "text-ink"}`}>
                          {v ?? "–"}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
          ) : (
            <p className="text-body text-ink-2">Nothing to show for these choices. Choose another centre or programme.</p>
          )}
          <p className="text-body-sm text-ink-2">
            {preview.rowCount.toLocaleString("en-NG")} rows{preview.truncated ? " · showing the first 200 · the download has them all" : ""}
          </p>
        </section>
      ) : null}
    </div>
  );
}
