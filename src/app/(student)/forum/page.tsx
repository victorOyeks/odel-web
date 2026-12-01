import type { Metadata } from "next";
import { requireStudent } from "@/lib/student";
import { StudentFrame } from "@/components/student/home";
import { ForumList } from "@/components/support/forum-pages";

export const metadata: Metadata = { title: "Course forums" };

/** F-01 the forums of her registered courses. */
export default async function StudentForums() {
  const s = await requireStudent();
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="forum" title="Course forums">
      <ForumList base="/forum" />
    </StudentFrame>
  );
}
