import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { TeachCourses } from "@/lib/types-b3";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { Badge } from "@/components/ui/badge";
import { FilterSelect } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { LiveSearchForm } from "@/components/ui/live-search";

export const metadata: Metadata = { title: "My courses" };

/** T-01 My courses (the lecturer's offerings this semester; every course for the ODeL office and read-only roles). */
export default async function TeachingPage({ searchParams }: PageProps<"/staff/teaching">) {
  const sp = await searchParams;
  const semesterId = typeof sp.semesterId === "string" ? sp.semesterId : "";
  const role = await activeRole();
  const r = await apiGet<TeachCourses>(`/content/courses${semesterId ? `?semesterId=${encodeURIComponent(semesterId)}` : ""}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the courses" />;
  const d = r.data;
  const lecturer = role === "LECTURER";
  return (
    <>
      <PageHeader title={lecturer ? "My courses" : "Course content"} subtitle={`${d.semester?.label ?? "This semester"} · ${d.subtitle}`} />
      {d.semesters.length > 1 ? (
        <LiveSearchForm action="/staff/teaching" label="Choose a semester" className="flex">
          <FilterSelect label="Semester" name="semesterId" defaultValue={d.semester?.id ?? ""}>
            {d.semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </FilterSelect>
        </LiveSearchForm>
      ) : null}
      {d.items.length ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {d.items.map((c) => (
            <li key={c.offeringId} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <span className="flex-1 font-mono text-label-sm text-ink-2">{c.course.code}</span>
                {c.empty ? <Badge tone="neutral">Not started</Badge> : <Badge tone={c.weeksReady === c.weeks ? "success" : "info"}>{c.readyLabel}</Badge>}
              </div>
              <h2 className="text-h4 text-ink">{c.course.title}</h2>
              <p className="flex items-center gap-1.5 text-body-sm text-ink-2">
                <Icon name="groups" size={16} className="text-icon-2" />
                {c.students.toLocaleString("en-NG")} students
                {!lecturer && c.lecturer ? ` · ${c.lecturer.fullName}` : ""}
              </p>
              {c.empty && c.canEdit ? <p className="rounded-md bg-warning-subtle px-3 py-2 text-body-sm text-warning-ink">Course is empty: start with the outline, or copy last session&apos;s course.</p> : null}
              <div className="flex-1" />
              <Link
                href={`/staff/teaching/${c.offeringId}${c.empty ? "" : "/content"}`}
                className={
                  c.empty && c.canEdit
                    ? "inline-flex h-12 items-center justify-center rounded-md bg-brand px-4 text-label text-white hover:brightness-110 md:h-10"
                    : "inline-flex h-12 items-center justify-center rounded-md border-[1.5px] border-brand px-4 text-label text-brand hover:bg-brand-subtle md:h-10"
                }
              >
                {c.empty && c.canEdit ? "Set up course" : c.canEdit ? "Open course" : "View course"}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyCard title={lecturer ? "You have no courses this semester" : "No courses this semester"} icon="menu_book">
          {lecturer ? "Courses appear here when the ODeL office names you as the lecturer in Staffing. Ask them if one is missing." : "Courses appear when the semester's catalogue and staffing are set up."}
        </EmptyCard>
      )}
    </>
  );
}
