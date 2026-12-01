import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { DELIVERY_LABEL, DELIVERY_TONE } from "@/lib/b7";
import { lagos } from "@/lib/b9";
import type { CentreMessage } from "@/lib/types-b7";
import { StatCard, StatGrid } from "@/components/b7/bits";
import { PageHeader } from "@/components/shell/page-header";
import { Card, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Message delivery" };

/** FG-03b a facilitator's message and its delivery per student (centre-service sends it, as a coordinator's message). */
export default async function GroupMessage({ params }: PageProps<"/staff/groups/messages/[id]">) {
  const { id } = await params;
  const res = await apiGet<CentreMessage>(`/support/groups/messages/${id}`).then(expectSession);
  if (!res.ok)
    return (
      <>
        <TextLink href="/staff/groups/messages">← Sent messages</TextLink>
        <LoadFailed result={res} what="the message" />
      </>
    );
  const m = res.data;
  return (
    <>
      <TextLink href="/staff/groups/messages">← Sent messages</TextLink>
      <PageHeader title={m.subject} subtitle={`To ${m.audience} · from ${m.from.name} (${m.from.role}) · ${lagos(m.sentAt)}`} />
      <StatGrid>
        <StatCard label="Sent" icon="mark_email_read" value={m.delivery.sent} />
        <StatCard label="Sending" icon="hourglass_top" value={m.delivery.queued} />
        <StatCard label="Failed" icon="error" value={m.delivery.failed} tone={m.delivery.failed ? "danger" : "neutral"} />
        <StatCard label="Not sent" icon="block" value={m.delivery.notSent} sub="Turned off, no email address, or a test address" />
      </StatGrid>
      <Card title="Message">
        <p className="text-body-lg whitespace-pre-wrap text-ink">{m.body}</p>
      </Card>
      <DataTable
        caption="Delivery per student"
        rows={m.recipients ?? []}
        rowKey={(r) => `${r.name}-${r.matricNumber ?? r.role}`}
        columns={[
          { header: "Student", cell: (r) => r.name },
          { header: "Matric number", cell: (r) => r.matricNumber ?? "—" },
          { header: "Email", cell: (r) => <Badge tone={DELIVERY_TONE[r.status] ?? "neutral"}>{r.error ? `${DELIVERY_LABEL[r.status] ?? r.status} · ${r.error}` : (DELIVERY_LABEL[r.status] ?? r.status)}</Badge> },
          { header: "In-app bell", cell: (r) => (r.bell ? "Delivered" : "No account yet") },
        ]}
      />
    </>
  );
}
