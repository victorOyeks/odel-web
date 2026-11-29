import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { ResultsAudit, SheetList } from "@/lib/types-b6";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { FilterSelect } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager } from "@/components/ui/nav-bits";
import { ResultsTabs } from "@/components/results/tabs";

export const metadata: Metadata = { title: "Results audit trail" };
const SIZE = 25;

/** "ca 21" for {ca: 21}; nested values flattened. */
function show(v: unknown): string {
  if (v == null) return "";
  if (typeof v !== "object") return String(v);
  return Object.entries(v as Record<string, unknown>)
    .filter(([k, x]) => x != null && k !== "studentId")
    .map(([k, x]) => `${k} ${typeof x === "object" ? JSON.stringify(x) : String(x)}`)
    .join(" · ");
}

/** RS-14 every results action: who, when, what, old → new; filter by course, person, action and dates. */
export default async function AuditPage({ searchParams }: PageProps<"/staff/results/audit">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const page = Number(one("page")) || 0;
  const params = new URLSearchParams();
  for (const k of ["courseId", "actorId", "action", "from", "to"]) if (one(k)) params.set(k, one(k));
  const [r, list] = await Promise.all([apiGet<ResultsAudit>(`/results/audit?${params}&page=${page}&size=${SIZE}`).then(expectSession), apiGet<SheetList>("/results/sheets")]);
  if (!r.ok) return <LoadFailed result={r} what="the audit trail" />;
  const d = r.data;
  const href = (p: number) => {
    const u = new URLSearchParams(params);
    if (p) u.set("page", String(p));
    return `/staff/results/audit${u.size ? `?${u}` : ""}`;
  };
  return (
    <>
      <PageHeader title={`Audit trail · results · ${list.ok ? list.data.semester?.label ?? "" : ""}`} subtitle="Every score typed or uploaded, every decision, approval, return, publication, hold, change and retry: who, when, and the old and new values." />
      <ResultsTabs active="audit" />
      <LiveSearchForm action="/staff/results/audit" label="Filter the audit trail" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
        <FilterSelect label="Course" name="courseId" defaultValue={one("courseId")}>
          <option value="">All</option>
          {d.filters.courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Person" name="actorId" defaultValue={one("actorId")}>
          <option value="">Everyone</option>
          {d.filters.people.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Action" name="action" defaultValue={one("action")}>
          <option value="">All</option>
          {d.filters.actions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </FilterSelect>
        <label className="flex items-center gap-2 text-body text-ink-2">
          From
          <input type="date" name="from" defaultValue={one("from")} className="h-12 rounded-md border border-line-strong bg-surface px-2 text-body text-ink md:h-10" />
        </label>
        <label className="flex items-center gap-2 text-body text-ink-2">
          To
          <input type="date" name="to" defaultValue={one("to")} className="h-12 rounded-md border border-line-strong bg-surface px-2 text-body text-ink md:h-10" />
        </label>
      </LiveSearchForm>
      {d.items.length ? (
        <>
          <ol className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
            {d.items.map((a, i) => (
              <li key={`${a.at}-${i}`} className="grid gap-1 px-4 py-3 md:grid-cols-[140px_200px_minmax(0,1fr)] md:gap-4">
                <span className="text-body-sm text-ink-2">{a.label}</span>
                <span className="text-body text-ink">
                  <span className="font-semibold">{a.actor?.name ?? "System"}</span>
                  <span className="block text-body-sm text-ink-2">{a.actionLabel}{a.course ? ` · ${a.course}` : ""}</span>
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-body text-ink">{a.summary}</span>
                  {a.old || a.new ? (
                    <span className="font-mono text-body-sm break-words text-ink-2">
                      {show(a.old) || "—"} → {show(a.new) || "—"}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
          <Pager page={d.page} size={d.size} total={d.total} href={href} noun="actions" />
        </>
      ) : (
        <EmptyCard title={params.size ? "Nothing matches these filters" : "Nothing recorded yet"} icon="history">
          {params.size ? "Clear a filter to see more." : "Every results action shows here once lecturers start entering scores."}
        </EmptyCard>
      )}
    </>
  );
}
