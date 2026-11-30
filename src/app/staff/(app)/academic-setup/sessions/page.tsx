import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { activeRole, canRunSemesters } from "@/lib/active-role";
import { expectSession } from "@/lib/guard";
import type { AcademicSession } from "@/lib/types-b1";
import type { PromotionPreview } from "@/lib/types-b11";
import { LoadFailed } from "@/components/staff/load-state";
import { SessionsView } from "@/components/academic/sessions";

export const metadata: Metadata = { title: "Sessions & semesters" };

/** W-11 Sessions & semesters, W-11b edit, W-11c new; B11 each semester's status and the close / open / next-session steps. */
export default async function SessionsPage() {
  const [res, role] = await Promise.all([apiGet<{ items: AcademicSession[] }>("/academic/sessions").then(expectSession), activeRole()]);
  if (!res.ok) return <LoadFailed result={res} what="the sessions" />;
  // A session started from the one before has a promotion: while it can be undone, say so (a first session has none: 404).
  const active = res.data.items.find((s) => s.status === "ACTIVE");
  const promo = active ? await apiGet<PromotionPreview>(`/academic/sessions/${active.id}/promotion?size=1`) : null;
  const applied = promo?.ok && promo.data.applied?.status === "APPLIED" ? { ...promo.data.applied, sessionId: active!.id, sessionName: active!.name } : null;
  return <SessionsView sessions={res.data.items} canEdit={canRunSemesters(role)} promotion={applied} />;
}
