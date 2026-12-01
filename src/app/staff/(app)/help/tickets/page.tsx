import type { Metadata } from "next";
import { one } from "@/lib/b7";
import { MyTicketsPage } from "@/components/support/help-pages";

export const metadata: Metadata = { title: "My tickets" };

/** SH-01 "My tickets": the tickets this staff member raised. */
export default async function StaffMyTickets({ searchParams }: PageProps<"/staff/help/tickets">) {
  const sp = await searchParams;
  return <MyTicketsPage base="/staff/help" page={Number(one(sp, "page")) || 0} />;
}
