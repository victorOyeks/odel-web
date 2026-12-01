import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { dayTimeLabel } from "@/lib/b10";
import type { PlatformHealth } from "@/lib/types-b10";
import { PageHeader } from "@/components/shell/page-header";
import { Card, LoadFailed } from "@/components/staff/load-state";
import { StatCard, StatGrid } from "@/components/b7/bits";
import { CheckNow } from "@/components/b10/console";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";

export const metadata: Metadata = { title: "Platform health" };

const pc = (v: number | null | undefined) => (v == null ? "–" : `${v.toFixed(1)}%`);

/** SA-06 platform health: each service's uptime over 24 hours and 30 days, video, payments and email (the platform sends no SMS). */
export default async function HealthPage() {
  const r = await apiGet<PlatformHealth>("/platform/health").then(expectSession);
  const header = (d?: PlatformHealth) => <PageHeader title="Platform health" subtitle={d?.checkedAt ? `Checked ${dayTimeLabel(d.checkedAt)} · every service is asked every minute` : "Every service is asked every minute"} actions={<CheckNow />} />;
  if (!r.ok)
    return (
      <>
        {header()}
        <LoadFailed result={r} what="platform health" />
      </>
    );
  const d = r.data;
  const down = d.services.filter((s) => !s.up);
  return (
    <>
      {header(d)}
      <Banner tone={d.overall === "OK" ? "success" : d.overall === "DEGRADED" ? "warning" : "info"} title={d.overallLabel}>
        {down.length ? `Not answering: ${down.map((s) => s.label).join(", ")}. Check its logs on the server, then press Check now.` : "Every service answered its last check."}
      </Banner>
      <StatGrid cols={3}>
        <StatCard label="Video (Bunny)" value={d.video.reachable ? "Reachable" : "Not reachable"} sub={d.video.message ?? (d.video.mode === "fake" ? "Test mode" : undefined)} icon="videocam" tone={d.video.reachable ? "neutral" : "danger"} />
        <StatCard label="Payments (Paystack)" value={d.payments.reachable ? "Reachable" : "Not reachable"} sub={d.payments.message ?? (d.payments.lastWebhookLabel ? `Last webhook ${d.payments.lastWebhookLabel}` : "No webhook yet")} icon="payments" tone={d.payments.reachable ? "neutral" : "danger"} />
        <StatCard label="Email" value={`${d.email.sentLast24h.toLocaleString("en-NG")} sent`} sub={d.email.message ?? `${d.email.failedLast24h} failed in 24 hours · last sent ${d.email.lastSentLabel ?? "–"}`} icon="mail" tone={d.email.failedLast24h ? "warning" : "neutral"} />
      </StatGrid>
      <Card title="Services">
        <DataTable
          caption="Services"
          rows={d.services}
          rowKey={(s) => s.name}
          columns={[
            { header: "Service", cell: (s) => <span className="flex flex-col"><span className="text-label text-ink">{s.label}</span><span className="font-mono text-body-sm text-ink-2">{s.name}</span></span> },
            { header: "Now", cell: (s) => <Badge tone={s.up ? "success" : "danger"}>{s.up ? "Up" : "Down"}</Badge> },
            { header: "Uptime 24 h", cell: (s) => pc(s.uptime24h), numeric: true },
            { header: "Uptime 30 days", cell: (s) => pc(s.uptime30d), numeric: true },
            { header: "Answer time", cell: (s) => (s.responseMs == null ? "–" : `${s.responseMs} ms`), numeric: true },
          ]}
        />
      </Card>
      <p className="text-body-sm text-ink-2">The platform sends email and in-app messages only, so there is no SMS row.</p>
    </>
  );
}
