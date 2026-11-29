import Link from "next/link";
import type { SheetItem } from "@/lib/types-b6";
import { SHEET_TONE } from "@/lib/b6";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager } from "@/components/ui/nav-bits";

const SIZE = 25;

/** RS-01 result sheets: live search by course, a status filter, 25 a page. */
export function SheetList({ items, action, q, status, page, lecturerView }: { items: SheetItem[]; action: string; q: string; status: string; page: number; lecturerView: boolean }) {
  const needle = q.trim().toLowerCase();
  const rows = items.filter((s) => (!status || s.status === status) && (!needle || `${s.course.code} ${s.course.title} ${s.lecturer?.fullName ?? ""}`.toLowerCase().includes(needle)));
  const shown = rows.slice(page * SIZE, page * SIZE + SIZE);
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (status) u.set("status", status);
    if (p) u.set("page", String(p));
    return `${action}${u.size ? `?${u}` : ""}`;
  };
  return (
    <div className="flex flex-col gap-3">
      <LiveSearchForm action={action} label="Find a result sheet" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchBox placeholder="Course code, title or lecturer" label="Search result sheets" defaultValue={q} />
        <FilterSelect label="Status" name="status" defaultValue={status}>
          <option value="">All</option>
          <option value="DRAFT">Draft</option>
          <option value="RETURNED">Returned</option>
          <option value="SUBMITTED">In approval</option>
          <option value="APPROVED">Approved</option>
          <option value="PUBLISHED">Published</option>
        </FilterSelect>
      </LiveSearchForm>
      <DataTable
        caption="Result sheets"
        rows={shown}
        rowKey={(s) => s.id}
        columns={[
          {
            header: "Course",
            cell: (s) => (
              <Link href={`/staff/results/sheets/${s.id}`} className="font-semibold text-ink hover:underline">
                <span className="font-mono">{s.course.code}</span> · {s.course.title}
              </Link>
            ),
          },
          ...(lecturerView ? [] : [{ header: "Lecturer", cell: (s: SheetItem) => s.lecturer?.fullName ?? "—" }]),
          { header: "Students", cell: (s) => s.students.toLocaleString("en-NG"), numeric: true },
          { header: "Coursework", cell: (s) => `${s.caIn} in` },
          { header: "Exam", cell: (s) => (s.students - s.examIn ? `${s.examIn} in · ${s.students - s.examIn} missing` : `${s.examIn} in`) },
          { header: "Status", cell: (s) => <Badge tone={SHEET_TONE[s.status]}>{s.status === "SUBMITTED" && s.waitingSinceLabel ? `${s.statusLabel} · ${s.waitingSinceLabel}` : s.statusLabel}</Badge> },
        ]}
        rowAction={(s) => (
          <Link href={`/staff/results/sheets/${s.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
            {s.canEdit ? (s.missing ? `Open · ${s.missing} missing` : "Open") : "View"}
          </Link>
        )}
      />
      <Pager page={page} size={SIZE} total={rows.length} href={qs} noun="result sheets" />
    </div>
  );
}
