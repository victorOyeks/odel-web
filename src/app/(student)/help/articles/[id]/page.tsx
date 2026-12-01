import type { Metadata } from "next";
import { requireStudent } from "@/lib/student";
import { StudentFrame } from "@/components/student/home";
import { ArticleView } from "@/components/support/help-pages";

export const metadata: Metadata = { title: "Help article" };

/** H-03 one help article. */
export default async function HelpArticlePage({ params }: PageProps<"/help/articles/[id]">) {
  const [{ id }, s] = await Promise.all([params, requireStudent()]);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="help" title="Help">
      <ArticleView id={id} base="/help" />
    </StudentFrame>
  );
}
