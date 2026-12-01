import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { activeRole, canRunSemesters } from "@/lib/active-role";
import { expectSession } from "@/lib/guard";
import type { AcademicSession } from "@/lib/types-b1";
import type { CloseCheck } from "@/lib/types-b11";
import { LoadFailed } from "@/components/staff/load-state";
import { CloseSemesterView } from "@/components/semester/close";

export const metadata: Metadata = { title: "Close the semester" };

/** B11 close page: checklist → what closing will do → close; the closed and already-closed states. */
export default async function CloseSemesterPage({ params, searchParams }: PageProps<"/staff/academic-setup/sessions/semesters/[semesterId]/close">) {
  const [{ semesterId }, sp] = await Promise.all([params, searchParams]);
  const [check, sessions, role] = await Promise.all([
    apiGet<CloseCheck>(`/academic/semesters/${semesterId}/close-check`).then(expectSession),
    apiGet<{ items: AcademicSession[] }>("/academic/sessions"),
    activeRole(),
  ]);
  if (!check.ok) return <LoadFailed result={check} what="the checklist" />;
  const session = sessions.ok ? sessions.data.items.find((s) => s.id === check.data.semester.sessionId) : undefined;
  const second = session?.semesters.find((x) => x.number === 2)?.id ?? null;
  return <CloseSemesterView key={`${check.data.semester.status}-${check.data.blocking}`} check={check.data} canAct={canRunSemesters(role)} justClosed={sp.done === "1"} secondSemesterId={second} />;
}
