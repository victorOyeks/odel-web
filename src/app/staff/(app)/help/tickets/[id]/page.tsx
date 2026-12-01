import type { Metadata } from "next";
import { MyTicketPage } from "@/components/support/help-pages";

export const metadata: Metadata = { title: "Ticket" };

/** SH-03 a ticket this staff member raised. */
export default async function StaffMyTicket({ params }: PageProps<"/staff/help/tickets/[id]">) {
  const { id } = await params;
  return <MyTicketPage id={id} base="/staff/help" />;
}
