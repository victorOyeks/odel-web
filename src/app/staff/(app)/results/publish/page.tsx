import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { formatShort } from "@/lib/format";
import type { Hold, PublishView } from "@/lib/types-b6";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { HoldStudent, PublishBox, ReleaseHold } from "@/components/results/publish";
import { ResultsTabs } from "@/components/results/tabs";

export const metadata: Metadata = { title: "Publish results" };

/** RS-15 … RS-15h publishing (now or later) with released vs held counts, and the held students. */
export default async function PublishPage() {
  const role = await activeRole();
  const [r, holds] = await Promise.all([apiGet<PublishView>("/results/publish").then(expectSession), apiGet<{ items: Hold[] }>("/results/holds")]);
  if (!r.ok) return <LoadFailed result={r} what="publishing" />;
  const v = r.data;
  const active = holds.ok ? holds.data.items.filter((h) => h.status === "ACTIVE") : [];
  const released = holds.ok ? holds.data.items.filter((h) => h.status === "RELEASED") : [];
  const canHold = role === "ODEL_DIRECTOR" || role === "ODEL_ADMIN" || role === "REGISTRY";
  return (
    <>
      <PageHeader title={`Publish results · ${v.semester?.label ?? ""}`} subtitle={v.note ?? "Held results are never for fees. Corrections after publishing go through a change request."} />
      <ResultsTabs active="publish" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Course sheets approved", `${v.sheets.approved} of ${v.sheets.total}`, v.sheets.waiting.length ? `${v.sheets.waiting.length} still in approval` : "all approved"],
          ["Released", v.students.release.toLocaleString("en-NG"), "students told when published"],
          ["Held", String(v.students.held), `${v.holds.conduct} conduct case${v.holds.conduct === 1 ? "" : "s"} · ${v.holds.university} at the university's request`],
          ["Students", v.students.total.toLocaleString("en-NG"), "on the approved sheets"],
        ].map(([k, val, sub]) => (
          <div key={k} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{val}</span>
            <span className="text-body-sm text-ink-2">{sub}</span>
          </div>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
        <PublishBox v={v} semesterId={v.semester?.id ?? ""} />
        <section aria-labelledby="wait-h" className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
          <h2 id="wait-h" className="text-h4 text-ink">{v.sheets.waiting.length ? `Still in approval (${v.sheets.waiting.length})` : "Published so far"}</h2>
          {v.sheets.waiting.length ? (
            <ul className="flex flex-col gap-1">
              {v.sheets.waiting.map((w) => (
                <li key={w.code} className="flex items-center gap-2 text-body">
                  <span className="font-mono text-ink">{w.code}</span>
                  <span className="text-ink-2">{w.statusLabel}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {v.published.length ? (
            <ul className="flex flex-col gap-1">
              {v.published.map((p) => (
                <li key={p.id} className="text-body text-ink">{`${p.label} · ${p.sheets} sheets · ${p.released.toLocaleString("en-NG")} released · ${p.held} held${p.by ? ` · ${p.by}` : ""}`}</li>
              ))}
            </ul>
          ) : !v.sheets.waiting.length ? (
            <p className="text-body text-ink-2">Nothing published yet this semester.</p>
          ) : null}
        </section>
      </div>
      <section aria-labelledby="holds-h" className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-1 flex-col gap-1">
            <h2 id="holds-h" className="text-h4 text-ink">{`Held results (${active.length})`}</h2>
            <p className="text-body text-ink-2">A conduct case is released when the panel decides it; a university hold when the university clears the student. Held records go to the portal when released.</p>
          </div>
          {canHold ? <HoldStudent semesterId={v.semester?.id ?? ""} /> : null}
        </div>
        {active.length ? (
          <DataTable
            caption="Held results"
            rows={active}
            rowKey={(h) => h.id}
            columns={[
              { header: "Student", cell: (h) => <span><span className="font-semibold">{h.student.fullName}</span> <span className="font-mono text-ink-2">{h.student.matricNumber}</span></span> },
              { header: "Centre", cell: (h) => h.centre ?? "—" },
              { header: "Reason", cell: (h) => <Badge tone={h.reason === "CONDUCT" ? "danger" : "warning"}>{h.reasonLabel}</Badge> },
              { header: "Note", cell: (h) => h.note ?? "—" },
              { header: "Since", cell: (h) => `${formatShort(h.since)}${h.by ? ` · ${h.by}` : ""}` },
            ]}
            rowAction={(h) => (canHold ? <ReleaseHold h={h} /> : null)}
          />
        ) : (
          <p className="rounded-lg border border-line bg-surface p-4 text-body text-ink-2">No results are held.</p>
        )}
        {released.length ? <p className="text-body-sm text-ink-2">{`Released earlier: ${released.map((h) => `${h.student.fullName} (${h.releasedAt ? formatShort(h.releasedAt) : ""})`).join(", ")}`}</p> : null}
      </section>
    </>
  );
}
