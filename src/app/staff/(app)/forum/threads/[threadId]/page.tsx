import type { Metadata } from "next";
import { ThreadPageView } from "@/components/support/forum-pages";

export const metadata: Metadata = { title: "Forum thread" };

/** FM-03 a thread for a moderator: reply, pin, lock, hide, restore, warn. */
export default async function StaffThread({ params, searchParams }: PageProps<"/staff/forum/threads/[threadId]">) {
  const [{ threadId }, sp] = await Promise.all([params, searchParams]);
  return <ThreadPageView threadId={threadId} base="/staff/forum" posted={sp.posted === "1"} />;
}
