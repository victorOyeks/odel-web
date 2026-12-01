import "server-only";
import type { ReactNode } from "react";
import { apiGet, getSession } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { ApiResult } from "@/lib/api/result";
import type { MyCentre } from "@/lib/types-b7";
import type { RoleCode } from "@/lib/types";
import { PageHeader } from "@/components/shell/page-header";
import { PageState } from "@/components/ui/page-state";
import { TabLinks } from "@/components/ui/nav-bits";
import { LoadFailed } from "@/components/staff/load-state";
import { CentreSwitcher } from "@/components/b7/client-bits";

export interface CentreCtx {
  role: RoleCode | undefined;
  centres: MyCentre[];
  centre: MyCentre;
  /** The coordinator and the ODeL admin change things; the director and management only read. */
  canWrite: boolean;
  /** `?centre=` for links when the person has more than one centre. */
  q: string;
}

/** The centre a /staff/centre page is about: `?centre=` or the first of my centres. Null with the page to show instead. */
export async function centreContext(sp: Record<string, string | string[] | undefined>): Promise<{ ok: true; ctx: CentreCtx } | { ok: false; page: ReactNode }> {
  const session = await getSession();
  const role = session?.roles.find((r) => r.id === session.activeRoleId)?.role;
  // The exam officer reads every centre's room timetable only (B10): the centre list comes from the university's centres.
  const listPath = role === "EXAM_OFFICER" ? "/academic/centres" : "/centre/centres";
  const res = await apiGet<{ items: MyCentre[] }>(listPath).then(expectSession);
  if (!res.ok) return { ok: false, page: <LoadFailed result={res} what="your study centre" /> };
  const centres = res.data.items;
  if (!centres.length)
    return {
      ok: false,
      page: (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="no-access" headingLevel={1} title="You do not coordinate a study centre this session">
            Ask the ODeL office to name you on Staffing. Your centre&apos;s pages appear here once they do.
          </PageState>
        </section>
      ),
    };
  const want = typeof sp.centre === "string" ? sp.centre : "";
  // A centre that is not one of mine still goes to the API, which refuses it plainly (not_your_centre).
  const centre = centres.find((c) => c.id === want) ?? (want ? { id: want, code: "", name: "", students: 0 } : centres[0]);
  return { ok: true, ctx: { role, centres, centre, canWrite: role === "CENTRE_COORDINATOR" || role === "ODEL_ADMIN", q: centres.length > 1 || want ? `centre=${encodeURIComponent(centre.id)}` : "" } };
}

/** "?centre=…" or "" for links inside the centre pages; extra params appended. */
export const withCentre = (c: CentreCtx, path: string, extra = "") => {
  const parts = [c.q, extra].filter(Boolean).join("&");
  return parts ? `${path}?${parts}` : path;
};

/** A page whose data call was refused because the centre is not hers (403 not_your_centre) says so plainly. */
export function CentreLoadFailed({ result, what }: { result: ApiResult<unknown>; what: string }) {
  if (!result.ok && result.status === 403 && result.error.error === "not_your_centre")
    return (
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind="no-access" headingLevel={1} title="This is not your centre">
          {result.error.message} Choose one of your centres from the menu.
        </PageState>
      </section>
    );
  return <LoadFailed result={result} what={what} />;
}

/** The header of every centre page: the centre's name, the switcher and the page's own actions. */
export function CentreHeader({ c, title, subtitle, path, actions }: { c: CentreCtx; title: string; subtitle?: ReactNode; path: string; actions?: ReactNode }) {
  return (
    <PageHeader
      title={title}
      subtitle={subtitle}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <CentreSwitcher centres={c.centres} current={c.centre.id} path={path} />
          {actions}
        </div>
      }
    />
  );
}

/** CD-05 / CD-06 tabs are separate pages; this keeps the coordinator's centre pages one place. */
export function CentreTabs({ c, active }: { c: CentreCtx; active: "dashboard" | "students" | "sessions" | "timetable" | "computers" | "messages" | "profile" | "reports" | "payments" }) {
  if (c.role === "CENTRE_COORDINATOR") return null; // her menu has these pages
  if (c.role === "EXAM_OFFICER") return null; // only the room timetable is his
  const t = (key: typeof active, label: string, href: string) => ({ key, label, href: withCentre(c, href) });
  return (
    <TabLinks
      label="Centre pages"
      active={active}
      tabs={[
        t("dashboard", "Dashboard", "/staff/centre"),
        t("students", "Students", "/staff/centre/students"),
        t("sessions", "In person", "/staff/centre/sessions"),
        t("timetable", "Room timetable", "/staff/centre/timetable"),
        t("computers", "Computers", "/staff/centre/computers"),
        t("messages", "Messages", "/staff/centre/messages"),
        t("profile", "Centre profile", "/staff/centre/profile"),
        t("reports", "Reports", "/staff/centre/reports"),
        t("payments", "Payments", "/staff/centre/payments"),
      ]}
    />
  );
}
