import type { Metadata } from "next";
import { ArticlesPage } from "@/components/support/articles-page";

export const metadata: Metadata = { title: "Platform help articles" };

/** The platform team's help articles, shown to every university. */
export default async function ConsoleArticles({ searchParams }: PageProps<"/console/support/articles">) {
  const sp = await searchParams;
  return <ArticlesPage sp={sp} base="/support/articles" platform canEdit />;
}
