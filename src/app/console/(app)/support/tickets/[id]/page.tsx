import type { Metadata } from "next";
import { apiGet, getSession } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Category, Ticket } from "@/lib/types-b9";
import { LoadFailed } from "@/components/staff/load-state";
import { StaffTicket } from "@/components/support/staff-ticket";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Platform ticket" };

/** TQ-06 one ticket at the platform team: the whole conversation, the clock, mark fixed (TQ-06b), send back (TQ-06c). */
export default async function PlatformTicket({ params }: PageProps<"/console/support/tickets/[id]">) {
  const { id } = await params;
  const [res, cats, session] = await Promise.all([apiGet<Ticket>(`/support/platform/tickets/${id}`).then(expectSession), apiGet<{ items: Category[] }>("/support/categories"), getSession()]);
  return (
    <>
      <TextLink href="/support/tickets">← Platform tickets</TextLink>
      {res.ok ? <StaffTicket key={res.data.id} initial={res.data} api="/support/platform/tickets" categories={cats.ok ? cats.data.items : []} people={[]} meId={session?.user.id} /> : <LoadFailed result={res} what="the ticket" />}
    </>
  );
}
