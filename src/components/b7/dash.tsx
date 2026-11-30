import "server-only";
import type { ReactNode } from "react";
import { getSession } from "@/lib/api/server";
import type { ApiResult } from "@/lib/api/result";
import type { RoleCode } from "@/lib/types";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { PageState } from "@/components/ui/page-state";
import { TabLinks } from "@/components/ui/nav-bits";
import { RefreshNow, Updated } from "./client-bits";

export const DASH_ROLES: RoleCode[] = ["ODEL_DIRECTOR", "ODEL_ADMIN", "MANAGEMENT"];

/** The active role on a dashboard page; null with the page to show when the role has no dashboards. */
export async function dashRole(): Promise<{ ok: true; role: RoleCode; readOnly: boolean; canRefresh: boolean; canMessage: boolean } | { ok: false; page: ReactNode }> {
  const s = await getSession();
  const role = s?.roles.find((r) => r.id === s.activeRoleId)?.role;
  if (!role || !DASH_ROLES.includes(role))
    return {
      ok: false,
      page: (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="no-access" headingLevel={1}>
            The dashboards are for the ODeL director, the ODeL office and university management. {role === "CENTRE_COORDINATOR" ? "Your own centre's dashboard is under Dashboard in the menu." : "Switch role from the menu, or ask the ODeL office to update your access."}
          </PageState>
        </section>
      ),
    };
  return { ok: true, role, readOnly: role === "MANAGEMENT", canRefresh: role === "ODEL_DIRECTOR" || role === "ODEL_ADMIN", canMessage: role === "ODEL_DIRECTOR" || role === "ODEL_ADMIN" };
}

/** Header of a dashboard page: "Updated N min ago" for everyone, Refresh now for the director and admin. */
export function DashHeader({ title, subtitle, computedAt, canRefresh, actions }: { title: string; subtitle?: ReactNode; computedAt?: string; canRefresh?: boolean; actions?: ReactNode }) {
  return (
    <PageHeader
      title={title}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {subtitle}
          <Updated computedAt={computedAt} />
        </span>
      }
      actions={
        <div className="flex flex-wrap items-start gap-2">
          {actions}
          {canRefresh ? <RefreshNow /> : null}
        </div>
      }
    />
  );
}

export function DashFailed({ result, what }: { result: ApiResult<unknown>; what: string }) {
  if (!result.ok && result.status === 403 && result.error.error)
    return (
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind="no-access" headingLevel={1}>
          {result.error.message ?? "You cannot see this page."}
        </PageState>
      </section>
    );
  return <LoadFailed result={result} what={what} />;
}

/** DR-02 tabs: Overview, Courses, Students (Help requests arrive with D9). */
export function CentreDetailTabs({ id, active }: { id: string; active: "overview" | "courses" | "students" }) {
  return (
    <TabLinks
      label="Centre"
      active={active}
      tabs={[
        { key: "overview", label: "Overview", href: `/staff/dashboard/centres/${id}` },
        { key: "courses", label: "Courses", href: `/staff/dashboard/centres/${id}?tab=courses` },
        { key: "students", label: "Students", href: `/staff/dashboard/centres/${id}?tab=students` },
      ]}
    />
  );
}
