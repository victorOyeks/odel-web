import { redirect } from "next/navigation";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { Paged, Thread } from "@/lib/types-b9";

/** F-02b the forum rules: the pinned, locked thread ("Read first"). E-54 "Read the forum rules" links here. */
export default async function ForumRules({ params }: PageProps<"/forum/[forumId]/rules">) {
  const [{ forumId }] = await Promise.all([params, requireStudent()]);
  const res = await apiGet<Paged<Thread>>(`/support/forums/${forumId}/threads?filter=PINNED&size=20`);
  const rules = res.ok ? (res.data.items.find((t) => t.locked) ?? res.data.items[0]) : undefined;
  redirect(rules ? `/forum/threads/${rules.id}` : `/forum/${forumId}`);
}
