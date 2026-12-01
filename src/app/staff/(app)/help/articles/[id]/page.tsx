import type { Metadata } from "next";
import { ArticleView } from "@/components/support/help-pages";

export const metadata: Metadata = { title: "Help article" };

export default async function StaffHelpArticle({ params }: PageProps<"/staff/help/articles/[id]">) {
  const { id } = await params;
  return <ArticleView id={id} base="/staff/help" />;
}
