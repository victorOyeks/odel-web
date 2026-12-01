import type { Metadata } from "next";
import { getSession } from "@/lib/api/server";
import { ReportsPage } from "@/components/support/forum-pages";

export const metadata: Metadata = { title: "Reported posts" };

/** FM-01 / FM-02 reported posts. The "forum.post_reported" bell links here. */
export default async function ForumReports({ params, searchParams }: PageProps<"/staff/forum/[forumId]/reports">) {
  const [{ forumId }, sp, session] = await Promise.all([params, searchParams, getSession()]);
  const role = session?.roles.find((r) => r.id === session.activeRoleId)?.role;
  return <ReportsPage forumId={forumId} sp={sp} base="/staff/forum" readOnly={role === "ODEL_DIRECTOR" || role === "MANAGEMENT"} />;
}
