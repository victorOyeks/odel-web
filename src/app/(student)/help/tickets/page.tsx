import type { Metadata } from "next";
import { requireStudent } from "@/lib/student";
import { one } from "@/lib/b7";
import { StudentFrame } from "@/components/student/home";
import { MyTicketsPage } from "@/components/support/help-pages";

export const metadata: Metadata = { title: "My tickets" };

/** H-06 my tickets, open and closed. */
export default async function StudentTickets({ searchParams }: PageProps<"/help/tickets">) {
  const [sp, s] = await Promise.all([searchParams, requireStudent()]);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="help" title="My tickets">
      <MyTicketsPage base="/help" page={Number(one(sp, "page")) || 0} />
    </StudentFrame>
  );
}
