import type { Metadata } from "next";
import { TicketQueue } from "@/components/support/queue";

export const metadata: Metadata = { title: "Platform tickets" };

/** TQ-05 the platform team's queue: tickets moved up from every university. */
export default async function PlatformQueue({ searchParams }: PageProps<"/console/support/tickets">) {
  const sp = await searchParams;
  return <TicketQueue sp={sp} base="/support/tickets" platform />;
}
