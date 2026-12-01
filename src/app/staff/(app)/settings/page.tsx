import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Preferences } from "@/lib/types-b9";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { NotificationSettings } from "@/components/support/preferences";

export const metadata: Metadata = { title: "Settings" };

/** N-01 for staff: which emails they get (the bell is always on). */
export default async function StaffSettings() {
  const r = await apiGet<Preferences>("/notifications/preferences").then(expectSession);
  return (
    <>
      <PageHeader title="Notification settings" subtitle="Choose which emails you get. Everything still shows in the bell." />
      {r.ok ? <NotificationSettings initial={r.data} /> : <LoadFailed result={r} what="your settings" />}
    </>
  );
}
