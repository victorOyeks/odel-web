import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { CHANNEL_LABEL } from "@/lib/b9";
import { one, qs } from "@/lib/b7";
import type { Paged, TemplateRow } from "@/lib/types-b9";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Message templates" };

const CATEGORIES: [string, string][] = [
  ["LIVE_CLASSES", "Live classes"],
  ["DEADLINES", "Deadlines and assessments"],
  ["ANNOUNCEMENTS", "Announcements and centre sessions"],
  ["FORUM", "Forum replies"],
  ["SUPPORT", "Support tickets"],
  ["RESULTS", "Results, registration and exams"],
  ["MESSAGES", "Messages from your centre and facilitator"],
  ["PAYMENTS", "Payments"],
  ["ACCOUNT", "Sign-in and security"],
];

/** NT-01 every email and bell message the portal sends, with the ones the university changed marked. */
export default async function Templates({ searchParams }: PageProps<"/staff/templates">) {
  const sp = await searchParams;
  const q = one(sp, "q");
  const category = one(sp, "category");
  const page = Number(one(sp, "page")) || 0;
  const res = await apiGet<Paged<TemplateRow>>(`/notifications/templates${qs({ q, category, page, size: 50 })}`).then(expectSession);
  return (
    <>
      <PageHeader title="Message templates" subtitle="The emails and bell messages the portal sends. Change the wording for your university; the default stays underneath." />
      <LiveSearchForm action="/staff/templates" label="Search templates" className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchBox defaultValue={q} placeholder="Search messages" label="Search templates" />
        <FilterSelect label="Area" name="category" defaultValue={category}>
          <option value="">Everything</option>
          {CATEGORIES.map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </FilterSelect>
      </LiveSearchForm>
      {!res.ok ? (
        <LoadFailed result={res} what="the templates" />
      ) : res.data.items.length ? (
        <>
          <DataTable
            caption="Message templates"
            rows={res.data.items}
            rowKey={(t) => t.key}
            columns={[
              { header: "Message", cell: (t) => <Link href={`/staff/templates/${encodeURIComponent(t.key)}`} className="font-semibold text-brand hover:underline">{t.name}</Link> },
              { header: "Area", cell: (t) => t.categoryLabel ?? t.category },
              { header: "Goes by", cell: (t) => t.channels.map((c) => CHANNEL_LABEL[c] ?? c).join(" and ") },
              { header: "Wording", cell: (t) => (t.customised ? <Badge tone="brand">Changed</Badge> : <Badge>Default</Badge>) },
            ]}
          />
          <Pager page={page} size={res.data.size} total={res.data.total} href={(p) => `/staff/templates${qs({ q, category, page: p || null })}`} noun="messages" />
        </>
      ) : (
        <EmptyCard title="No messages match" icon="mail">
          Clear the search or choose another area.
        </EmptyCard>
      )}
    </>
  );
}
