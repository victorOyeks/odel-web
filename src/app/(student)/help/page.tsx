import type { Metadata } from "next";
import { requireStudent } from "@/lib/student";
import { StudentFrame } from "@/components/student/home";
import { HelpHome } from "@/components/support/help-pages";

export const metadata: Metadata = { title: "Help" };

/** H-01 help centre: search as she types, articles, and her tickets. */
export default async function HelpPage() {
  const s = await requireStudent();
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="help" title="Help">
      <HelpHome base="/help" />
    </StudentFrame>
  );
}
