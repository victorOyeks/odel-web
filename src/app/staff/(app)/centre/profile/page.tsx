import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Centre } from "@/lib/types-b1";
import type { CentreProfile } from "@/lib/types-b7";
import { CentreHeader, CentreLoadFailed, CentreTabs, centreContext, withCentre } from "@/components/centre/context";
import { RequestChange, RequestRow } from "@/components/centre/profile";
import { Facts } from "@/components/b7/bits";
import { Card } from "@/components/staff/load-state";
import { Banner } from "@/components/ui/banner";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Centre profile" };

/** CD-07 centre profile; CD-07b request a change; CD-07c requested, approved or declined. Set up by the ODeL office. */
export default async function CentreProfilePage({ searchParams }: PageProps<"/staff/centre/profile">) {
  const sp = await searchParams;
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const [res, ac] = await Promise.all([apiGet<CentreProfile>(`/centre/centres/${c.centre.id}/profile`).then(expectSession), apiGet<Centre>(`/academic/centres/${c.centre.id}`)]);
  if (!res.ok) return <CentreLoadFailed result={res} what="your centre's profile" />;
  const d = res.data;
  const pending = d.requests.find((r) => r.status === "PENDING");
  return (
    <>
      <CentreHeader c={c} path="/staff/centre/profile" title="Centre profile" subtitle={`${d.centre.name} · set up by the ODeL office`} actions={c.canWrite ? <RequestChange centreId={c.centre.id} current={{ OPENING_HOURS: d.openingHours, PHONE: d.centre.phone, POWER_BACKUP: d.powerBackup }} /> : null} />
      <CentreTabs c={c} active="profile" />
      {pending ? <Banner tone="info" title={pending.banner ?? "A change is waiting for the ODeL office"} /> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Details">
          <Facts
            items={[
              { label: "Centre", value: `${d.centre.name} (${d.centre.code})` },
              { label: "Address", value: ac.ok ? [ac.data.address, ac.data.state].filter(Boolean).join(", ") || "Not set" : "—" },
              { label: "Coordinator", value: d.coordinator?.fullName ?? "No coordinator" },
              { label: "Phone", value: d.centre.phone ?? "Not set" },
              { label: "Opening hours", value: d.openingHours ?? "Not set" },
              { label: "Power backup", value: d.powerBackup ?? "Not set" },
            ]}
          />
        </Card>
        <Card title="Rooms and computers" actions={<TextLink href={withCentre(c, "/staff/centre/computers")}>Manage computers</TextLink>}>
          <ul className="flex flex-col divide-y divide-line">
            {d.rooms.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-body">
                <span className="font-semibold text-ink">{r.name}</span>
                <span className="text-ink-2">
                  {r.seats} seats{r.computers ? ` · ${r.working} of ${r.computers} computers working` : " · paper exams and tutorials"}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-body text-ink-2">
            {d.computers.working} of {d.computers.total} computers working · {d.lastCheck?.label ?? "No check recorded yet"}
          </p>
        </Card>
      </div>
      <Card title="Change requests">
        {d.requests.length ? (
          <ul className="flex flex-col gap-2">
            {d.requests.map((r) => (
              <RequestRow key={r.id} r={r} canWithdraw={c.canWrite} />
            ))}
          </ul>
        ) : (
          <p className="text-body text-ink-2">No requests yet. To change the opening hours, phone or power backup, use Request a change.</p>
        )}
      </Card>
    </>
  );
}
