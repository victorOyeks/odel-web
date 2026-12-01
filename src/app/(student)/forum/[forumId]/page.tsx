import type { Metadata } from "next";
import { requireStudent } from "@/lib/student";
import { StudentFrame } from "@/components/student/home";
import { ForumPage } from "@/components/support/forum-pages";

export const metadata: Metadata = { title: "Course forum" };

/** F-01 one course's forum. */
export default async function StudentForum({ params, searchParams }: PageProps<"/forum/[forumId]">) {
  const [{ forumId }, sp, s] = await Promise.all([params, searchParams, requireStudent()]);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="forum" title="Course forum">
      <ForumPage forumId={forumId} sp={sp} base="/forum" />
    </StudentFrame>
  );
}
