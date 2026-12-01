import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { Preferences } from "@/lib/types-b9";
import { StudentFrame } from "@/components/student/home";
import { NotificationSettings } from "@/components/support/preferences";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "Settings" };

/** N-01 notification settings (email per kind of message; the bell is always on). */
export default async function StudentSettings() {
  const s = await requireStudent();
  const r = await apiGet<Preferences>("/notifications/preferences");
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="settings" title="Settings">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">Notification settings</h1>
        <p className="text-body text-ink-2">Choose which emails you get. Everything still shows in the bell.</p>
      </div>
      {r.ok ? (
        <NotificationSettings initial={r.data} />
      ) : (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="error" action={<RetryButton variant="secondary" />}>
            We could not load your settings. Check your connection and try again.
          </PageState>
        </section>
      )}
    </StudentFrame>
  );
}
