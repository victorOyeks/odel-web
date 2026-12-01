import type { Metadata } from "next";
import { getSession } from "@/lib/api/server";
import { TicketQueue } from "@/components/support/queue";

export const metadata: Metadata = { title: "Support tickets" };

/** TQ-01 the centre's queue (coordinator), TQ-03 the ODeL office's (admin; director and management read). */
export default async function SupportQueue({ searchParams }: PageProps<"/staff/support/tickets">) {
  const [sp, session] = await Promise.all([searchParams, getSession()]);
  const role = session?.roles.find((r) => r.id === session.activeRoleId)?.role;
  return <TicketQueue sp={sp} base="/staff/support/tickets" role={role} />;
}
