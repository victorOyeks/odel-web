import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { DIFF_LABEL, Q_TONE } from "@/lib/b5";
import type { Bank, QuestionPage } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager, TextLink } from "@/components/ui/nav-bits";
import { BankActions, QuestionFromQuery } from "@/components/exams/banks";

export const metadata: Metadata = { title: "Question bank" };

/** XO-02 a bank's questions (filters, live search, review chips), XO-02b settings, XO-02c lock, XO-03 the editor, XO-03c review. */
export default async function BankPage({ params, searchParams }: PageProps<"/staff/question-banks/[bankId]">) {
  const { bankId } = await params;
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const status = str("status") || "ALL";
  const page = Number(str("page")) || 0;
  const qs = new URLSearchParams({ status, page: String(page), size: "50" });
  for (const k of ["topicId", "type", "difficulty", "q", "mine"]) if (str(k)) qs.set(k, str(k));
  const [b, list] = await Promise.all([apiGet<Bank>(`/exam/banks/${bankId}`).then(expectSession), apiGet<QuestionPage>(`/exam/banks/${bankId}/questions?${qs}`)]);
  if (!b.ok) return <LoadFailed result={b} what="the question bank" />;
  const bank = b.data;
  const here = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    Object.entries({ status: status === "ALL" ? "" : status, topicId: str("topicId"), type: str("type"), difficulty: str("difficulty"), q: str("q"), ...extra }).forEach(([k, v]) => v && p.set(k, v));
    return `/staff/question-banks/${bankId}${p.size ? `?${p}` : ""}`;
  };
  const c = list.ok ? list.data.counts : bank.counts;
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href="/staff/question-banks">← Question banks</TextLink>
        <PageHeader title={`${bank.course.code} · ${bank.course.title}`} subtitle={bank.subtitle} />
      </div>
      {str("done") ? <Banner tone="success" title={str("done")} /> : null}
      {bank.lock ? (
        <Banner tone="info" icon="lock" title={bank.lock.label}>
          {`Version ${bank.version}. Nothing in the bank can change until it is unlocked${bank.lock.until ? `; locked until ${bank.lock.until}` : ""}. Published exams keep their own copy.`}
        </Banner>
      ) : null}
      <BankActions bank={bank} canAdd={bank.can.add} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <ChipLinks
            label="Status"
            active={status}
            chips={[
              { key: "ALL", label: `All (${c.all})`, href: here({ status: "" }) },
              { key: "AWAITING_REVIEW", label: `Awaiting review (${c.awaitingReview})`, href: here({ status: "AWAITING_REVIEW" }) },
              { key: "RETURNED", label: `Returned (${c.returned})`, href: here({ status: "RETURNED" }) },
              { key: "APPROVED", label: `Approved (${c.approved})`, href: here({ status: "APPROVED" }) },
              { key: "RETIRED", label: `Retired (${c.retired})`, href: here({ status: "RETIRED" }) },
            ]}
          />
          <LiveSearchForm action={`/staff/question-banks/${bankId}`} label="Find a question" className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
            {status !== "ALL" ? <input type="hidden" name="status" value={status} /> : null}
            <FilterSelect label="Topic" name="topicId" defaultValue={str("topicId")}>
              <option value="">All</option>
              {bank.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Type" name="type" defaultValue={str("type")}>
              <option value="">All</option>
              <option value="OBJECTIVE">Objective</option>
              <option value="THEORY">Theory</option>
            </FilterSelect>
            <FilterSelect label="Difficulty" name="difficulty" defaultValue={str("difficulty")}>
              <option value="">All</option>
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </FilterSelect>
            <SearchBox defaultValue={str("q")} placeholder="Words or question number" label="Find a question" />
          </LiveSearchForm>
          {!list.ok ? (
            <LoadFailed result={list} what="the questions" />
          ) : list.data.items.length ? (
            <>
              <DataTable
                caption="Questions"
                rows={list.data.items}
                rowKey={(q) => q.id}
                columns={[
                  {
                    header: "Question",
                    cell: (q) => (
                      <Link href={here({ page: page ? String(page) : "", open: q.id })} scroll={false} className="flex gap-2 text-ink hover:underline">
                        <span className="font-mono text-ink-2">{q.number}</span>
                        <span className="line-clamp-2">{q.text}</span>
                      </Link>
                    ),
                  },
                  { header: "Topic", cell: (q) => q.topic.name },
                  { header: "Type", cell: (q) => q.typeLabel },
                  { header: "Difficulty", cell: (q) => DIFF_LABEL[q.difficulty] },
                  { header: "Status", cell: (q) => <Badge tone={Q_TONE[q.status]}>{q.statusLabel}</Badge> },
                ]}
              />
              <Pager page={list.data.page} size={list.data.size} total={list.data.total} noun="questions" href={(p) => here({ page: String(p) })} />
            </>
          ) : (
            <EmptyCard title={str("q") || status !== "ALL" ? "No question matches" : "No questions yet"} icon="quiz">
              {str("q") || status !== "ALL" ? "Clear the filters, or search by question number." : bank.can.add ? "Add a question, or import many at once from the template." : "Questions appear here as lecturers add them."}
            </EmptyCard>
          )}
        </div>
        <aside className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
          <h2 className="text-h4 text-ink">Approved by topic</h2>
          <p className="text-body-sm text-ink-2">Easy / medium / hard objective questions that draw rules can use.</p>
          <ul className="flex flex-col gap-2">
            {bank.topics.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 text-body">
                <span className="text-ink">{t.name}</span>
                <span className="font-mono text-ink-2">
                  {t.approved.easy} / {t.approved.medium} / {t.approved.hard}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-body-sm text-ink-2">{bank.counts.theory} theory questions · {bank.reviewRequired ? "a second person reviews each question" : "questions are approved as they are saved"}</p>
        </aside>
      </div>
      <QuestionFromQuery bank={bank} questionId={str("open") || null} />
    </>
  );
}
