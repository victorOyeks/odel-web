import Link from "next/link";
import { FEE_TONE, pc, qs } from "@/lib/b7";
import type { ReportStudentList } from "@/lib/types-b7";
import { EmptyCard } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager } from "@/components/ui/nav-bits";

/** DR-02c and every "open" with list students: the read-only students list from the reporting store (live search, filters, paging). */
export function ReportStudents({ d, action, params, keep = {} }: { d: ReportStudentList; action: string; params: Record<string, string>; keep?: Record<string, string> }) {
  const page = Number(params.page) || 0;
  const href = (p: number) => `${action}${qs({ ...keep, ...params, page: p || null })}`;
  return (
    <div className="flex flex-col gap-3">
      <LiveSearchForm action={action} label="Find a student" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {Object.entries(keep).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {params.centreId && !keep.centreId ? <input type="hidden" name="centreId" value={params.centreId} /> : null}
        <SearchBox placeholder="Name or matric number" label="Search students" defaultValue={params.q} />
        <FilterSelect label="Programme" name="programmeId" defaultValue={params.programmeId}>
          <option value="">All</option>
          {(d.filters?.programmes ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Fee" name="fee" defaultValue={params.fee}>
          <option value="">All</option>
          <option value="PAID">Paid</option>
          <option value="NOT_PAID">Not paid</option>
        </FilterSelect>
        <FilterSelect label="Registered" name="registered" defaultValue={params.registered}>
          <option value="">All</option>
          <option value="true">Registered</option>
          <option value="false">Not registered</option>
        </FilterSelect>
        <FilterSelect label="Activity" name="inactive" defaultValue={params.inactive}>
          <option value="">All</option>
          <option value="true">Inactive 14+ days</option>
        </FilterSelect>
        <FilterSelect label="Sort" name="sort" defaultValue={params.sort}>
          <option value="">Name</option>
          <option value="lastActive">Least active first</option>
          <option value="attendance">Lowest attendance first</option>
          <option value="daysInactive">Most days inactive</option>
        </FilterSelect>
      </LiveSearchForm>
      {d.items.length ? (
        <>
          <DataTable
            caption="Students"
            rows={d.items}
            rowKey={(r) => r.studentId}
            columns={[
              { header: "Student", cell: (r) => <span className="flex flex-col"><span className="font-semibold text-ink">{r.fullName}</span><span className="font-mono text-body-sm text-ink-2">{r.matricNumber}</span></span> },
              { header: "Centre", cell: (r) => <Link href={`/staff/dashboard/centres/${r.centre.id}`} className="text-brand hover:underline">{r.centre.name}</Link> },
              { header: "Programme", cell: (r) => `${r.programme.name} · ${r.level}` },
              { header: "Registered", cell: (r) => (r.registered ? `Yes · ${r.courseCount ?? 0} courses` : "No") },
              { header: "Fee", cell: (r) => <Badge tone={FEE_TONE[r.fee] ?? "neutral"}>{r.fee === "PAID" ? "Paid" : "Not paid"}</Badge> },
              { header: "Last active", cell: (r) => <span className={r.inactive ? "font-semibold text-warning-ink" : ""}>{r.lastActiveLabel ?? "—"}</span> },
              { header: "Attendance", cell: (r) => pc(r.attendancePercent), numeric: true },
            ]}
          />
          <Pager page={page} size={d.size} total={d.total} href={href} noun="students" />
        </>
      ) : (
        <EmptyCard title="No students match" icon="person_search">
          {d.empty ?? "Clear a filter or search again."}
        </EmptyCard>
      )}
    </div>
  );
}
