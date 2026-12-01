import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import { lagos } from "@/lib/b9";
import type { GroupSent, Paged } from "@/lib/types-b9";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { DataTable } from "@/components/ui/data-table";
import { Pager, TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Sent messages" };

/** FG-04 the messages a facilitator sent to his groups; each opens its delivery. */
export default async function GroupMessages({ searchParams }: PageProps<"/staff/groups/messages">) {
  const page = Number(one(await searchParams, "page")) || 0;
  const res = await apiGet<Paged<GroupSent>>(`/support/groups/messages${qs({ page, size: 25 })}`).then(expectSession);
  return (
    <>
      <TextLink href="/staff/groups">← My groups</TextLink>
      <PageHeader title="Sent messages" subtitle="Messages to your groups, by email and in the bell" />
      {!res.ok ? (
        <LoadFailed result={res} what="your messages" />
      ) : res.data.items.length ? (
        <>
          <DataTable
            caption="Messages sent, newest first"
            rows={res.data.items}
            rowKey={(m) => m.id}
            columns={[
              { header: "Subject", cell: (m) => <Link href={`/staff/groups/messages/${m.id}`} className="font-semibold text-brand hover:underline">{m.subject}</Link> },
              { header: "Group", cell: (m) => [m.course?.code, m.centre?.name].filter(Boolean).join(" · ") },
              { header: "To", cell: (m) => `${m.audience} · ${m.count}` },
              { header: "Sent", cell: (m) => m.sentLabel ?? lagos(m.sentAt) },
            ]}
          />
          <Pager page={page} size={res.data.size} total={res.data.total} href={(p) => `/staff/groups/messages${qs({ page: p || null })}`} noun="messages" />
        </>
      ) : (
        <EmptyCard title="No messages yet" icon="mail">
          Open a group and use “Message the inactive” or “Message the group”.
        </EmptyCard>
      )}
    </>
  );
}
