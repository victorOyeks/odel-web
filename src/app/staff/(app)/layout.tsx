import { notFound, redirect } from "next/navigation";
import { requireSignedIn } from "@/lib/guard";
import { AppShell } from "@/components/shell/app-shell";
import { STAFF_FOOTER, staffNav, withCounts } from "@/components/shell/roles";
import { apiGet } from "@/lib/api/server";
import type { ProfileRequestList } from "@/lib/types-b3";
import type { CloseNotice } from "@/lib/types-b11";
import { CloseNoticeBanner } from "@/components/semester/notice";

/** Staff web shell for every signed-in staff page on a university host. */
export default async function StaffLayout({ children }: LayoutProps<"/staff">) {
  const { session, ctx, surface } = await requireSignedIn();
  if (surface !== "university") notFound();
  const active = session.roles.find((r) => r.id === session.activeRoleId);
  // A student session never gets the staff shell.
  if (active?.role === "STUDENT") redirect("/");
  // B3: the ODeL office sees how many profile requests are waiting beside the menu item.
  const reviewer = active?.role === "ODEL_ADMIN" || active?.role === "ODEL_DIRECTOR";
  // B11: coordinators, lecturers and other staff see a read-only notice once a semester of the active session is closed.
  const others = !reviewer && active?.role !== "MANAGEMENT";
  const [reqs, notice] = await Promise.all([
    reviewer ? apiGet<ProfileRequestList>("/students/profile-requests?status=PENDING&size=1") : null,
    others ? apiGet<CloseNotice>("/academic/close-notice") : null,
  ]);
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
      {notice?.ok && notice.data.message ? <CloseNoticeBanner notice={notice.data} /> : null}
      {children}
    </AppShell>
  );
}
