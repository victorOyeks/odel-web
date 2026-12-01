import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import { TYPE_LABEL } from "@/lib/b8";
import type { QuestionPage, QuestionType } from "@/lib/types-b8";
import { BankList } from "@/components/assessments/bank";
import { CourseHeader, loadCourse } from "@/components/assessments/headers";
import { LoadFailed } from "@/components/staff/load-state";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Question bank" };

/** The course's question bank (AB-03i empty): live search, kind filter, 25 a page; new, edit and remove for the lecturer. */
export default async function QuestionBank({ params, searchParams }: PageProps<"/staff/assessments/courses/[courseId]/bank">) {
  const { courseId } = await params;
  const sp = await searchParams;
  const r = await loadCourse(courseId);
  if (!r.ok) return <LoadFailed result={r} what="this course" />;
  const c = r.data;
  const q = one(sp, "q");
  const type = one(sp, "type");
  const page = Number(one(sp, "page")) || 0;
  const list = await apiGet<QuestionPage>(`/assessments/courses/${courseId}/questions${qs({ q, type, page, size: 25 })}`).then(expectSession);
  const base = `/staff/assessments/courses/${courseId}/bank`;
  return (
    <>
      <CourseHeader c={c} tab="bank" title="Question bank" />
      <LiveSearchForm action={base} label="Find a question" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchBox placeholder="Words in the question" label="Search questions" defaultValue={q} />
        <FilterSelect label="Kind" name="type" defaultValue={type}>
          <option value="">All</option>
          {(Object.keys(TYPE_LABEL) as QuestionType[]).map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </FilterSelect>
      </LiveSearchForm>
      {list.ok ? (
        <>
          <BankList key={`${q}|${type}|${page}`} courseId={courseId} items={list.data.items} canEdit={c.myRole === "LECTURER"} />
          <Pager page={page} size={list.data.size} total={list.data.total} href={(p) => `${base}${qs({ q, type, page: p || null })}`} noun="questions" />
        </>
      ) : (
        <LoadFailed result={list} what="the question bank" />
      )}
    </>
  );
}
