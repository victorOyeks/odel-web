import type { Metadata } from "next";
import { requireStudent } from "@/lib/student";
import { one } from "@/lib/b7";
import { StudentFrame } from "@/components/student/home";
import { NewTicketPage } from "@/components/support/help-pages";

export const metadata: Metadata = { title: "Raise a ticket" };

/** H-04 raise a ticket, then H-05 ticket sent. */
export default async function StudentNewTicket({ searchParams }: PageProps<"/help/tickets/new">) {
  const [sp, s] = await Promise.all([searchParams, requireStudent()]);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="help" title="Raise a ticket">
      <NewTicketPage base="/help" subject={one(sp, "subject")} student />
    </StudentFrame>
  );
}
