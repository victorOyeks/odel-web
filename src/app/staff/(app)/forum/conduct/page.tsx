import type { Metadata } from "next";
import { ConductPage } from "@/components/support/forum-pages";

export const metadata: Metadata = { title: "Forum conduct" };

/** FM-04 forum conduct reports (ODeL office; director and management read). */
export default async function ForumConduct({ searchParams }: PageProps<"/staff/forum/conduct">) {
  return <ConductPage sp={await searchParams} />;
}
