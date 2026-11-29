import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Bank } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { TextLink } from "@/components/ui/nav-bits";
import { ImportQuestions } from "@/components/exams/import";

export const metadata: Metadata = { title: "Import questions" };

/** XO-04 / XO-04c */
export default async function ImportPage({ params }: PageProps<"/staff/question-banks/[bankId]/import">) {
  const { bankId } = await params;
  const b = await apiGet<Bank>(`/exam/banks/${bankId}`).then(expectSession);
  if (!b.ok) return <LoadFailed result={b} what="the question bank" />;
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href={`/staff/question-banks/${bankId}`}>{`← ${b.data.course.code} bank`}</TextLink>
        <PageHeader title={`Import questions into ${b.data.course.code}`} subtitle="From the template (CSV or Excel). The check reports row by row; nothing is added until you confirm." />
      </div>
      <ImportQuestions bank={b.data} />
    </>
  );
}
