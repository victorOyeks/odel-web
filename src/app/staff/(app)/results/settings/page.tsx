import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { ResultsSettings } from "@/lib/types-b6";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { Card, LoadFailed } from "@/components/staff/load-state";
import { ApprovalOrder } from "@/components/results/settings";
import { ResultsTabs } from "@/components/results/tabs";

export const metadata: Metadata = { title: "Approval order" };

export default async function SettingsPage() {
  const [r, role] = await Promise.all([apiGet<ResultsSettings>("/results/settings").then(expectSession), activeRole()]);
  if (!r.ok) return <LoadFailed result={r} what="the approval order" />;
  return (
    <>
      <PageHeader title="Results approval order" subtitle="Each step locks the one before and can return a sheet to its lecturer with a comment. The order cannot change while sheets are being approved." />
      <ResultsTabs active="settings" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <Card title="Steps">
          <ApprovalOrder s={r.data} canEdit={role === "ODEL_ADMIN"} />
        </Card>
        <Card title="How it works">
          <ul className="flex list-disc flex-col gap-2 pl-5 text-body text-ink-2">
            <li>A return always goes to the lecturer. When she resubmits, the sheet climbs again from the first step.</li>
            <li>After the last step the ODeL director publishes, now or at a set time.</li>
            <li>Results are held only for an exam conduct case or at the university&apos;s request, never for fees.</li>
            <li>After submission a score changes only through a change request: HOD, then the ODeL director; Senate notes it.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
