import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { ChangeRequest } from "@/lib/types-b7";
import { AdminOnly } from "@/components/staff/admin-only";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { DecideRequest } from "@/components/centre/decide";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Centre change requests" };

/** Backlog D7 B17: centre profile change requests (CD-07b) waiting for the ODeL office, with Approve or Decline; the last decided below. */
export default async function ChangeRequestsPage({ searchParams }: PageProps<"/staff/centres/change-requests">) {
  const sp = await searchParams;
  const res = await apiGet<{ items: ChangeRequest[] }>("/centre/change-requests").then(expectSession);
  if (!res.ok) return <LoadFailed result={res} what="the change requests" />;
  const pending = res.data.items.filter((r) => r.status === "PENDING");
  const decided = res.data.items.filter((r) => r.status !== "PENDING").slice(0, 20);
  return (
    <AdminOnly>
      <TextLink href="/staff/centres">← Centres</TextLink>
      <PageHeader title="Centre change requests" subtitle={`${pending.length} waiting · opening hours, phone and power backup`} />
      {typeof sp.done === "string" ? <Banner tone="success" title={sp.done} /> : null}
      {pending.length ? (
        <DataTable
          caption="Waiting for a decision"
          rows={pending}
          rowKey={(r) => r.id}
          columns={[
            { header: "Centre", cell: (r) => <span className="font-semibold">{r.centre?.name ?? "—"}</span> },
            { header: "Change", cell: (r) => r.fieldLabel },
            { header: "Now → asked for", cell: (r) => <span>{r.current ?? "not set"} → <strong>{r.proposed}</strong></span> },
            { header: "Why", cell: (r) => r.reason ?? "—" },
            { header: "Asked by", cell: (r) => `${r.requestedBy ?? ""} · ${r.requestedLabel ?? ""}` },
          ]}
          rowAction={(r) => <DecideRequest r={r} />}
        />
      ) : (
        <EmptyCard title="Nothing waiting" icon="check_circle">
          Coordinators ask for changes from their centre profile. Requests appear here.
        </EmptyCard>
      )}
      {decided.length ? (
        <DataTable
          caption="Decided"
          rows={decided}
          rowKey={(r) => r.id}
          columns={[
            { header: "Centre", cell: (r) => r.centre?.name ?? "—" },
            { header: "Change", cell: (r) => `${r.fieldLabel}: ${r.proposed}` },
            { header: "Decision", cell: (r) => <Badge tone={r.status === "APPROVED" ? "success" : r.status === "DECLINED" ? "danger" : "neutral"}>{r.status === "APPROVED" ? "Approved" : r.status === "DECLINED" ? "Declined" : "Withdrawn"}</Badge> },
            { header: "By", cell: (r) => r.decidedBy ?? "—" },
            { header: "Reason", cell: (r) => r.declineReason ?? "—" },
          ]}
        />
      ) : null}
    </AdminOnly>
  );
}
