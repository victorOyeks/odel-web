import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Centre } from "@/lib/types-b1";
import { AdminOnly } from "@/components/staff/admin-only";
import { LoadFailed } from "@/components/staff/load-state";
import { CentresView } from "@/components/academic/centres";
import type { ChangeRequest } from "@/lib/types-b7";
import { Banner } from "@/components/ui/banner";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Study centres" };

/** W-14 centres, W-14b centre profile, W-14c add centre, W-14d add room. */
export default async function CentresPage({ searchParams }: PageProps<"/staff/centres">) {
  const sp = await searchParams;
  const [res, reqs] = await Promise.all([apiGet<{ items: Centre[] }>("/academic/centres").then(expectSession), apiGet<{ items: ChangeRequest[] }>("/centre/change-requests?status=PENDING")]);
  const waiting = reqs.ok ? reqs.data.items.length : 0;
  if (!res.ok) return <LoadFailed result={res} what="the study centres" />;
  return (
    <AdminOnly>
      {waiting ? (
        <Banner tone="info" title={`Change requests ${waiting}`} action={<TextLink href="/staff/centres/change-requests">Review</TextLink>}>
          Coordinators asked to change their centre&apos;s opening hours, phone or power backup.
        </Banner>
      ) : null}
      <CentresView centres={res.data.items} search={typeof sp.q === "string" ? sp.q : ""} openId={typeof sp.centre === "string" ? sp.centre : null} />
    </AdminOnly>
  );
}
