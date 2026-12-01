import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { StudentFrame } from "@/components/student/home";
import { ThreadPageView } from "@/components/support/forum-pages";

export const metadata: Metadata = { title: "Forum thread" };

/** F-02 a thread. The "forum.reply" bell and email link here; staff who follow a thread open it on the staff web. */
export default async function StudentThread({ params, searchParams }: PageProps<"/forum/threads/[threadId]">) {
  const [{ threadId }, sp, session] = await Promise.all([params, searchParams, getSession()]);
  if (session?.stage === "SIGNED_IN" && !session.roles.some((r) => r.role === "STUDENT")) redirect(`/staff/forum/threads/${threadId}`);
  const s = await requireStudent();
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="forum" title="Forum thread">
      <ThreadPageView threadId={threadId} base="/forum" posted={sp.posted === "1"} />
    </StudentFrame>
  );
}
