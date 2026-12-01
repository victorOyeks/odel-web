import type { Metadata } from "next";
import { ForumPage } from "@/components/support/forum-pages";

export const metadata: Metadata = { title: "Course forum" };

/** FM-00 a course forum for its moderators (Unanswered, Reported, Pinned) and readers. */
export default async function StaffForum({ params, searchParams }: PageProps<"/staff/forum/[forumId]">) {
  const [{ forumId }, sp] = await Promise.all([params, searchParams]);
  return <ForumPage forumId={forumId} sp={sp} base="/staff/forum" />;
}
