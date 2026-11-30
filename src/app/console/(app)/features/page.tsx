import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { dayTimeLabel } from "@/lib/b10";
import type { Page, TenantListItem } from "@/lib/types";
import type { FeatureList } from "@/lib/types-b10";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { FeatureSwitch } from "@/components/b10/console";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { PageState } from "@/components/ui/page-state";

export const metadata: Metadata = { title: "Feature switches" };

/** SA-07 feature switches per university; SA-07b the switch asks the reason. A locked feature says "Not available yet". */
export default async function FeaturesPage({ searchParams }: PageProps<"/console/features">) {
  const sp = await searchParams;
  const tenants = await apiGet<Page<TenantListItem>>("/platform/tenants?size=200").then(expectSession);
  const header = <PageHeader title="Feature switches" subtitle="Turn a feature on or off for one university. Its services read the switch within 30 seconds; every change is logged." />;
  if (!tenants.ok)
    return (
      <>
        {header}
        <LoadFailed result={tenants} what="the universities" />
      </>
    );
  const list = tenants.data.items;
  if (!list.length)
    return (
      <>
        {header}
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="empty" icon="toggle_on" title="No universities yet" action={<ButtonLink href="/universities/new">Add a university</ButtonLink>}>
            Feature switches belong to a university. Add one first.
          </PageState>
        </section>
      </>
    );
  const tenantId = list.some((t) => t.id === sp.tenant) ? (sp.tenant as string) : list[0].id;
  const r = await apiGet<FeatureList>(`/platform/tenants/${tenantId}/features`);
  return (
    <>
      {header}
      <LiveSearchForm action="/features" label="Choose a university" className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <FilterSelect label="University" name="tenant" defaultValue={tenantId}>
          {list.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </FilterSelect>
      </LiveSearchForm>
      {!r.ok ? (
        <LoadFailed result={r} what="the feature switches" />
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
          {r.data.items.map((f) => (
            <li key={f.key} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-label-lg text-ink">{f.label}</span>
                  {!f.available ? <Badge tone="neutral">{f.availabilityLabel ?? "Not available yet"}</Badge> : f.enabled ? <Badge tone="success">On</Badge> : <Badge tone="danger">Off</Badge>}
                </span>
                {f.description ? <span className="text-body text-ink-2">{f.description}</span> : null}
                {f.changedAt ? <span className="text-body-sm text-ink-2">{`${f.enabled ? "Switched on" : "Switched off"} ${dayTimeLabel(f.changedAt)}${f.changedBy ? ` by ${f.changedBy}` : ""}${f.reason ? ` · ${f.reason}` : ""}`}</span> : null}
              </span>
              <FeatureSwitch tenantId={tenantId} university={r.data.university} f={f} />
            </li>
          ))}
        </ul>
      )}
      <ButtonLink href={`/audit?tenantId=${tenantId}`} variant="ghost" leadingIcon="history">
        See the audit trail for this university
      </ButtonLink>
    </>
  );
}
