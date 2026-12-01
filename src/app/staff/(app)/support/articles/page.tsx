import type { Metadata } from "next";
import { getSession } from "@/lib/api/server";
import { ArticlesPage } from "@/components/support/articles-page";

export const metadata: Metadata = { title: "Help articles" };

/** FQ-01 / FQ-02 / FQ-02b the ODeL admin writes the university's help articles; the director and management read. */
export default async function StaffArticles({ searchParams }: PageProps<"/staff/support/articles">) {
  const [sp, session] = await Promise.all([searchParams, getSession()]);
  const role = session?.roles.find((r) => r.id === session.activeRoleId)?.role;
  return <ArticlesPage sp={sp} base="/staff/support/articles" canEdit={role === "ODEL_ADMIN"} />;
}
