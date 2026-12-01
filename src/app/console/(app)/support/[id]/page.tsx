import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { dayTimeLabel } from "@/lib/b10";
import type { SupportView } from "@/lib/types-b10";
import { Card, LoadFailed } from "@/components/staff/load-state";
import { Facts } from "@/components/b7/bits";
import { SupportBanner } from "@/components/b10/console";
import { ButtonLink } from "@/components/ui/button";
import { PageState } from "@/components/ui/page-state";

export const metadata: Metadata = { title: "Support view" };

/** SA-08c a read-only view of one account (details, roles, recent activity) with the banner and timer; SA-08d after it ended. */
export default async function SupportViewPage({ params }: PageProps<"/console/support/[id]">) {
  const { id } = await params;
  const r = await apiGet<SupportView>(`/platform/support-views/${encodeURIComponent(id)}`).then(expectSession);
  if (!r.ok) {
    if (r.status === 410)
      return (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="later" headingLevel={1} title="This support view has ended" action={<ButtonLink href="/support">Start a new one</ButtonLink>}>
            {r.error.message ?? "Start a new one with a reason if you still need to look."}
          </PageState>
        </section>
      );
    return <LoadFailed result={r} what="the support view" />;
  }
  const v = r.data;
  const a = v.account;
  return (
    <>
      <SupportBanner view={v} />
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">{a?.fullName ?? "Account"}</h1>
        <p className="text-body text-ink-2">{`${a?.university.name ?? ""} · ${v.reason} · ${v.ticket} · started ${dayTimeLabel(v.startedAt)} by ${v.startedBy}`}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card title="Account">
          <Facts
            items={[
              { label: "Email", value: a?.email ?? "–" },
              ...(a?.matricNumber ? [{ label: "Matric number", value: a.matricNumber }] : []),
              { label: "Status", value: a?.status.toLowerCase().replace(/_/g, " ") ?? "–" },
              { label: "Roles", value: a?.roles.map((x) => `${x.label}${x.scope ? ` · ${x.scope}` : ""}`).join("; ") || "–" },
              { label: "Last sign-in", value: dayTimeLabel(a?.lastSignInAt) },
              { label: "Two-step sign-in", value: a?.twoStepSetUp ? "Set up" : "Not set up" },
              { label: "Locked now", value: a?.lockedNow ? "Yes, after wrong passwords" : "No" },
              { label: "Privacy notice accepted", value: dayTimeLabel(a?.consentAt) },
              { label: "Account created", value: dayTimeLabel(a?.createdAt) },
            ]}
          />
        </Card>
        <Card title="Recent activity">
          {v.activity?.length ? (
            <ol className="flex flex-col gap-3">
              {v.activity.map((x, i) => (
                <li key={i} className="flex flex-col border-l-2 border-line pl-3">
                  <span className="text-body-sm text-ink-2">{dayTimeLabel(x.at)}</span>
                  <span className="text-body text-ink">{x.summary}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-body text-ink-2">No activity recorded yet.</p>
          )}
        </Card>
      </div>
      <p className="text-body-sm text-ink-2">This view only shows the account; it never acts as the user. Opening it, each read and ending it are on the university&apos;s audit trail.</p>
      <ButtonLink href={`/audit?tenantId=${a?.university.id ?? ""}`} variant="ghost" leadingIcon="history">
        See the audit trail
      </ButtonLink>
    </>
  );
}
