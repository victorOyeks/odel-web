import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { lagos } from "@/lib/b9";
import { one, qs } from "@/lib/b7";
import type { ArticleRow, Category, NoAnswer, Paged } from "@/lib/types-b9";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager, TabLinks } from "@/components/ui/nav-bits";
import { ArticleManager } from "./articles";

type SP = Record<string, string | string[] | undefined>;

/** FQ-01 / FQ-02 the help-article manager and "Searches with no answer". Staff web (the ODeL admin) or console (platform-wide). */
export async function ArticlesPage({ sp, base, platform = false, canEdit }: { sp: SP; base: string; platform?: boolean; canEdit: boolean }) {
  const tab = one(sp, "tab") === "no-answer" ? "no-answer" : "articles";
  const page = Number(one(sp, "page")) || 0;
  const title = platform ? "Platform help articles" : "Help articles";
  const subtitle = platform ? "Articles every university's students and staff see" : "Articles your students and staff find in Help";
  const tabs = (
    <TabLinks
      label="Help articles"
      active={tab}
      tabs={[
        { key: "articles", label: "Articles", href: base },
        { key: "no-answer", label: "Searches with no answer", href: `${base}?tab=no-answer` },
      ]}
    />
  );

  if (tab === "no-answer") {
    const res = await apiGet<Paged<NoAnswer>>(`/support/help/manage/no-answer${qs({ page, size: 25 })}`).then(expectSession);
    return (
      <>
        <PageHeader title={title} subtitle="What people searched for and did not find. Write an article for the common ones." />
        {tabs}
        {!res.ok ? (
          <LoadFailed result={res} what="the searches" />
        ) : res.data.items.length ? (
          <>
            <DataTable
              caption="Searches with no answer, most searched first"
              rows={res.data.items}
              rowKey={(r) => r.query}
              columns={[
                { header: "Search", cell: (r) => `“${r.query}”` },
                { header: "Times searched", cell: (r) => r.searches.toLocaleString("en-NG") },
                { header: "Last searched", cell: (r) => lagos(r.lastAt) },
                ...(canEdit
                  ? [
                      {
                        header: "",
                        cell: (r: NoAnswer) => (
                          <Link href={`${base}?new=${encodeURIComponent(r.query)}`} className="font-semibold text-brand hover:underline">
                            Write an article
                          </Link>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
            <Pager page={page} size={res.data.size} total={res.data.total} href={(p) => `${base}${qs({ tab: "no-answer", page: p || null })}`} noun="searches" />
          </>
        ) : (
          <EmptyCard title="Every search found an answer" icon="search">
            Searches that find nothing appear here, counted once when the person presses Enter or leaves the box.
          </EmptyCard>
        )}
      </>
    );
  }

  const status = one(sp, "status");
  const q = one(sp, "q");
  const [res, cats] = await Promise.all([apiGet<Paged<ArticleRow>>(`/support/help/manage/articles${qs({ status, q, page, size: 25 })}`).then(expectSession), apiGet<{ items: Category[] }>("/support/categories")]);
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      {tabs}
      <LiveSearchForm action={base} label="Search articles" className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchBox defaultValue={q} placeholder="Search titles and text" label="Search articles" />
        <FilterSelect label="Status" name="status" defaultValue={status}>
          <option value="">All</option>
          <option value="PUBLISHED">Published</option>
          <option value="DRAFT">Draft</option>
          <option value="UNPUBLISHED">Unpublished</option>
        </FilterSelect>
      </LiveSearchForm>
      {res.ok ? (
        <>
          <ArticleManager key={one(sp, "new")} rows={res.data.items} categories={cats.ok ? cats.data.items : []} canEdit={canEdit} platform={platform} startNew={canEdit ? one(sp, "new") || undefined : undefined} />
          <Pager page={page} size={res.data.size} total={res.data.total} href={(p) => `${base}${qs({ status, q, page: p || null })}`} noun="articles" />
        </>
      ) : (
        <LoadFailed result={res} what="the help articles" />
      )}
    </>
  );
}
