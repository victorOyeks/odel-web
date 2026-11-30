import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { DELIVERY_LABEL, DELIVERY_TONE } from "@/lib/b7";
import type { CentreMessage } from "@/lib/types-b7";
import { CentreLoadFailed, centreContext, withCentre } from "@/components/centre/context";
import { StatCard, StatGrid } from "@/components/b7/bits";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Message delivery" };

/** A sent message and its delivery per recipient (email status from notification-service; the bell item when she has an account). */
export default async function MessageDelivery({ params, searchParams }: PageProps<"/staff/centre/messages/[messageId]">) {
  const [{ messageId }, sp] = await Promise.all([params, searchParams]);
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const res = await apiGet<CentreMessage>(`/centre/messages/${messageId}`).then(expectSession);
  if (!res.ok) return <CentreLoadFailed result={res} what="the message" />;
  const m = res.data;
  return (
    <>
      <TextLink href={withCentre(c, "/staff/centre/messages")}>← Messages</TextLink>
      <PageHeader title={m.subject} subtitle={`To ${m.audience} · from ${m.from.name} (${m.from.role}) · ${new Date(m.sentAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })}`} />
      <StatGrid>
        <StatCard label="Sent" icon="mark_email_read" value={m.delivery.sent} />
        <StatCard label="Sending" icon="hourglass_top" value={m.delivery.queued} />
        <StatCard label="Failed" icon="error" value={m.delivery.failed} tone={m.delivery.failed ? "danger" : "neutral"} />
        <StatCard label="Not sent" icon="block" value={m.delivery.notSent} sub="No email address, or a test address" />
      </StatGrid>
      <Card title="Message">
        <p className="text-body-lg whitespace-pre-wrap text-ink">{m.body}</p>
      </Card>
      <DataTable
        caption="Delivery per recipient"
        rows={m.recipients ?? []}
        rowKey={(r) => `${r.name}-${r.matricNumber ?? r.role}-${r.copy}`}
        columns={[
          { header: "Recipient", cell: (r) => `${r.name}${r.copy ? " (copy)" : ""}` },
          { header: "Matric / role", cell: (r) => r.matricNumber ?? r.role },
          { header: "Email", cell: (r) => r.email ?? "—" },
          { header: "Email status", cell: (r) => <Badge tone={DELIVERY_TONE[r.status] ?? "neutral"}>{r.error ? `${DELIVERY_LABEL[r.status]} · ${r.error}` : DELIVERY_LABEL[r.status] ?? r.status}</Badge> },
          { header: "In-app bell", cell: (r) => (r.bell ? "Delivered" : "No account yet") },
        ]}
      />
    </>
  );
}
