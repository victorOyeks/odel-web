import { notFound, redirect } from "next/navigation";
import { requireSignedIn } from "@/lib/guard";
import { AppShell } from "@/components/shell/app-shell";
import { STAFF_FOOTER, staffNav, withCounts } from "@/components/shell/roles";
import { apiGet } from "@/lib/api/server";
import type { ProfileRequestList } from "@/lib/types-b3";

/** Staff web shell for every signed-in staff page on a university host. */
export default async function StaffLayout({ children }: LayoutProps<"/staff">) {
  const { session, ctx, surface } = await requireSignedIn();
  if (surface !== "university") notFound();
  const active = session.roles.find((r) => r.id === session.activeRoleId);
  // A student session never gets the staff shell.
  if (active?.role === "STUDENT") redirect("/");
  // B3: the ODeL office sees how many profile requests are waiting beside the menu item.
  const reviewer = active?.role === "ODEL_ADMIN" || active?.role === "ODEL_DIRECTOR";
  const reqs = reviewer ? await apiGet<ProfileRequestList>("/students/profile-requests?status=PENDING&size=1") : null;
  const pending = reqs?.ok ? reqs.data.counts?.pending : undefined;
  return (
    <AppShell
      surface={surface}
      brand={{ name: ctx.tenant.name, logoUrl: ctx.tenant.logoUrl, portal: "ODeL Portal" }}
      user={session.user}
      roles={session.roles}
      activeRoleId={session.activeRoleId}
      nav={withCounts(staffNav(active?.role), { "/staff/students/profile-requests": pending })}
      footer={STAFF_FOOTER}
      idleTimeoutSeconds={session.idleTimeoutSeconds}
    >
      {children}
    </AppShell>
  );
}
