import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { ChangePasswordCard } from "@/components/console/console-sign-in";

export const metadata: Metadata = { title: "Settings" };

/** Console settings: for now, the signed-in person's own console password. */
export default function ConsoleSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" subtitle="Your own sign-in for the provider console." />
      <section aria-labelledby="pw-title" className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-1">
          <h2 id="pw-title" className="text-h3 text-ink">
            Your password
          </h2>
          <p className="text-body text-ink-2">
            You sign in with your email and this password, then the 6-digit code from your authenticator app. Forgot it? Sign out and choose Forgot password?
          </p>
        </div>
        <ChangePasswordCard />
      </section>
    </div>
  );
}
