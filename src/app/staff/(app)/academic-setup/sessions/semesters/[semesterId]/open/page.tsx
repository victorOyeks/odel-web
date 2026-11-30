import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { activeRole, canRunSemesters } from "@/lib/active-role";
import { expectSession } from "@/lib/guard";
import type { OpenForm } from "@/lib/types-b11";
import { LoadFailed } from "@/components/staff/load-state";
import { OpenSecondView } from "@/components/semester/open";

export const metadata: Metadata = { title: "Open the 2nd semester" };

/** B11 open the 2nd semester: dates, registration window, the fee (read-only), confirm. */
export default async function OpenSemesterPage({ params, searchParams }: PageProps<"/staff/academic-setup/sessions/semesters/[semesterId]/open">) {
  const [{ semesterId }, sp] = await Promise.all([params, searchParams]);
  const [form, role] = await Promise.all([apiGet<OpenForm>(`/academic/semesters/${semesterId}/open`).then(expectSession), activeRole()]);
  if (!form.ok) return <LoadFailed result={form} what="the semester" />;
  return <OpenSecondView form={form.data} canAct={canRunSemesters(role)} justOpened={sp.done === "1"} />;
}
