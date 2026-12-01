import type { Metadata } from "next";
import { requireStudent } from "@/lib/student";
import { StudentFrame } from "@/components/student/home";
import { MyTicketPage } from "@/components/support/help-pages";

export const metadata: Metadata = { title: "Ticket" };

/** H-07 the conversation; H-08 is it fixed; reopen; a closed ticket. The bell and email link here. */
export default async function StudentTicket({ params }: PageProps<"/help/tickets/[id]">) {
  const [{ id }, s] = await Promise.all([params, requireStudent()]);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="help" title="Ticket">
      <MyTicketPage id={id} base="/help" />
    </StudentFrame>
  );
}
