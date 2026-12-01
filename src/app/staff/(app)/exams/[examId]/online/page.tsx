import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { OnlineRules } from "@/lib/types-b10";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { TextLink } from "@/components/ui/nav-bits";
import { RulesForm } from "@/components/b10/proctoring";

export const metadata: Metadata = { title: "Online exam rules" };

/** PR-03 online exam rules: the window, the photo interval, warnings, tab switches and how long photos are kept. */
export default async function OnlineRulesPage({ params }: PageProps<"/staff/exams/[examId]/online">) {
  const { examId } = await params;
  const r = await apiGet<OnlineRules>(`/exam/exams/${encodeURIComponent(examId)}/online-rules`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the online exam rules" />;
  const d = r.data;
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href={`/staff/exams/${examId}`}>{`← ${d.course.code} exam`}</TextLink>
        <PageHeader
          title={`Online exam rules · ${d.course.code}`}
          subtitle={`${d.course.title} · ${d.windowLabel ?? "no window set yet"} · ${d.sittingsStarted} started online`}
          actions={<Badge tone={d.online ? "brand" : "neutral"}>{d.online ? "Online, proctored" : "At a centre"}</Badge>}
        />
      </div>
      <RulesForm rules={d} />
    </>
  );
}
