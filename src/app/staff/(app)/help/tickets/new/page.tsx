import type { Metadata } from "next";
import { one } from "@/lib/b7";
import { NewTicketPage } from "@/components/support/help-pages";

export const metadata: Metadata = { title: "Raise a ticket" };

/** SH-02 a staff member raises a ticket (it starts at the ODeL office; an ODeL admin's at the platform team). */
export default async function StaffNewTicket({ searchParams }: PageProps<"/staff/help/tickets/new">) {
  const sp = await searchParams;
  return <NewTicketPage base="/staff/help" subject={one(sp, "subject")} student={false} />;
}
