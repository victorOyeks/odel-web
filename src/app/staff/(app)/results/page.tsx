import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Inbox, ResultsSettings, SheetList as SheetListT } from "@/lib/types-b6";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { InboxView } from "@/components/results/inbox";
import { SheetList } from "@/components/results/sheet-list";
import { ResultsTabs } from "@/components/results/tabs";
import { Flash } from "@/components/results/flash";

export const metadata: Metadata = { title: "Results" };

/** RS-01 the lecturer's result sheets; RS-08 / RS-12a / RS-13a the approver's inbox; the Registry and the ODeL admin start on Senate. */
export default async function ResultsHome({ searchParams }: PageProps<"/staff/results">) {
  const role = await activeRole();
  if (role === "REGISTRY" || role === "ODEL_ADMIN") redirect("/staff/results/senate");
  if (role === "MANAGEMENT") redirect("/staff/results/sheets");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  if (role === "LECTURER") {
    const list = await apiGet<SheetListT>("/results/sheets").then(expectSession);
    if (!list.ok) return <LoadFailed result={list} what="your result sheets" />;
    const d = list.data;
    return (
      <>
        <PageHeader title="My result sheets" subtitle={`${d.semester?.label ?? "This semester"} · coursework out of 30 + exam out of 70. Exam scores come from the exam marking (CBT or paper).`} />
        <ResultsTabs active="sheets" />
        {d.items.length ? (
          <SheetList items={d.items} action="/staff/results" q={one("q")} status={one("status")} page={Number(one("page")) || 0} lecturerView />
        ) : (
          <EmptyCard title="No result sheets yet" icon="task_alt">
            {d.empty ?? "A sheet appears for each course you teach once students are registered."}
          </EmptyCard>
        )}
      </>
    );
  }
  const [inbox, settings] = await Promise.all([apiGet<Inbox>("/results/approvals").then(expectSession), apiGet<ResultsSettings>("/results/settings")]);
  if (!inbox.ok) return <LoadFailed result={inbox} what="the results waiting for you" />;
  // The inbox names its semester (and each group's): no need to read /results/sheets for it.
  const semesterId = inbox.data.semester?.id ?? inbox.data.groups[0]?.semesterId ?? "";
  const semesterLabel = inbox.data.semester?.label ?? inbox.data.groups[0]?.semesterLabel ?? "";
  return (
    <>
      <PageHeader title={`Results approvals · ${inbox.data.stepLabel ?? ""}`} subtitle={`${semesterLabel} · approve a course or a whole ${inbox.data.step === "DIRECTOR" ? "faculty" : "department"}, or return a sheet to its lecturer with a comment.`} />
      <ResultsTabs active="home" />
      <Flash sp={sp} />
      <InboxView inbox={inbox.data} semesterId={semesterId} settings={settings.ok ? settings.data : null} />
    </>
  );
}
