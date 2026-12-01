import type { Metadata } from "next";
import { apiGet, getSession } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Person } from "@/lib/types-b1";
import type { Category, Ticket } from "@/lib/types-b9";
import { LoadFailed } from "@/components/staff/load-state";
import { StaffTicket } from "@/components/support/staff-ticket";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Ticket" };

/** TQ-02 / TQ-02c / TQ-04 one ticket for the centre or the ODeL office. The bell and email links land here. */
export default async function SupportTicket({ params }: PageProps<"/staff/support/tickets/[id]">) {
  const { id } = await params;
  const [res, cats, session] = await Promise.all([apiGet<Ticket>(`/support/tickets/${id}`).then(expectSession), apiGet<{ items: Category[] }>("/support/categories"), getSession()]);
  // Assigned to: the ODeL office's staff (only fetched when the ticket can be assigned).
  const people = res.ok && res.data.can.assign ? await apiGet<{ items: Person[] }>("/people?role=ODEL_ADMIN&size=100") : null;
  return (
    <>
      <TextLink href="/staff/support/tickets">← Support tickets</TextLink>
      {res.ok ? (
        <StaffTicket
          key={res.data.id}
          initial={res.data}
          api="/support/tickets"
          categories={cats.ok ? cats.data.items : []}
          people={people?.ok ? people.data.items.map((p) => ({ id: p.id, name: p.fullName })) : []}
          meId={session?.user.id}
        />
      ) : (
        <LoadFailed result={res} what="the ticket" />
      )}
    </>
  );
}
