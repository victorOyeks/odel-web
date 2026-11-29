import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { nameOf } from "@/lib/b5";
import type { ConsoleView } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { TextLink } from "@/components/ui/nav-bits";
import { Console } from "@/components/exams/console";

export const metadata: Metadata = { title: "Exam console" };

/** CO-04 … CO-06b (XO-10b read-only for the exam officer). */
export default async function ConsolePage({ params }: PageProps<"/staff/exam-day/[sittingId]">) {
  const { sittingId } = await params;
  const r = await apiGet<ConsoleView>(`/cbt/console/sittings/${sittingId}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the console" />;
  const v = r.data;
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href="/staff/exam-day">← Exam day</TextLink>
        <PageHeader title={`${v.slot.course.code} · ${nameOf(v.centre)} · ${nameOf(v.room)}`} subtitle={v.slot.label} />
      </div>
      <Console initial={v} />
    </>
  );
}
