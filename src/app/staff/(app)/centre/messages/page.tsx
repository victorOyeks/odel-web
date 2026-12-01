import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import type { CentreMessage } from "@/lib/types-b7";
import { CentreHeader, CentreLoadFailed, CentreTabs, centreContext, withCentre } from "@/components/centre/context";
import { EmptyCard } from "@/components/staff/load-state";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Messages" };

const when = (iso: string) => new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** CD-08 messages sent from the centre (email and in-app), with delivery per message. New messages start from the students list. */
export default async function CentreMessages({ searchParams }: PageProps<"/staff/centre/messages">) {
  const sp = await searchParams;
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const page = Number(one(sp, "page")) || 0;
  const res = await apiGet<{ items: CentreMessage[]; page: number; size: number; total: number }>(`/centre/messages${qs({ centreId: c.centre.id, page, size: 25 })}`).then(expectSession);
  if (!res.ok) return <CentreLoadFailed result={res} what="the messages" />;
  const d = res.data;
  return (
    <>
      <CentreHeader
        c={c}
        path="/staff/centre/messages"
        title="Messages"
        subtitle="Sent by email and in the portal's bell"
        actions={
          c.canWrite ? (
            <ButtonLink href={withCentre(c, "/staff/centre/students")} leadingIcon="mail">
              Message students
            </ButtonLink>
          ) : null
        }
      />
      <CentreTabs c={c} active="messages" />
      {d.items.length ? (
        <>
          <DataTable
            caption="Messages sent"
            rows={d.items}
            rowKey={(m) => m.id}
            columns={[
              {
                header: "Subject",
                cell: (m) => (
                  <Link href={withCentre(c, `/staff/centre/messages/${m.id}`)} className="font-semibold text-ink hover:underline">
                    {m.subject}
                  </Link>
                ),
              },
              { header: "To", cell: (m) => m.audience },
              { header: "From", cell: (m) => m.from.name },
              { header: "Sent", cell: (m) => when(m.sentAt) },
              // The list carries no delivery (it is read from notification-service when a message is opened).
              { header: "Delivery", cell: (m) => (
                <Link href={withCentre(c, `/staff/centre/messages/${m.id}`)} className="text-brand hover:underline">
                  {`${m.count} ${m.count === 1 ? "person" : "people"} · see delivery`}
                </Link>
              ) },
            ]}
          />
          <Pager page={page} size={d.size} total={d.total} href={(p) => withCentre(c, "/staff/centre/messages", p ? `page=${p}` : "")} noun="messages" />
        </>
      ) : (
        <EmptyCard title="No messages yet" icon="mail">
          Tick students on the students list, or use “Message these 37” on a filtered list, to write to them by email and in-app.
        </EmptyCard>
      )}
    </>
  );
}
