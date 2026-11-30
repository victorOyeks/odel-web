import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { CheckInView, InPersonSession } from "@/lib/types-b7";
import { CentreLoadFailed, centreContext, withCentre } from "@/components/centre/context";
import { CheckInScreen } from "@/components/centre/check-in";
import { PageHeader } from "@/components/shell/page-header";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Check-in QR" };

/** CD-06c / CD-06f / CD-06g the check-in QR for a tutorial. Only the centre's coordinator and the ODeL admin see the QR. */
export default async function CheckInPage({ params, searchParams }: PageProps<"/staff/centre/sessions/[sessionId]/check-in">) {
  const [{ sessionId }, sp] = await Promise.all([params, searchParams]);
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const [s, v] = await Promise.all([apiGet<InPersonSession>(`/centre/sessions/${sessionId}`).then(expectSession), apiGet<CheckInView>(`/centre/sessions/${sessionId}/check-in`).then(expectSession)]);
  if (!s.ok) return <CentreLoadFailed result={s} what="the session" />;
  if (!v.ok) return <CentreLoadFailed result={v} what="check-in" />;
  return (
    <>
      <TextLink href={withCentre(c, `/staff/centre/sessions/${sessionId}`)}>← Register</TextLink>
      <PageHeader title={`Check-in · ${s.data.title}`} subtitle={`${s.data.label} · ${s.data.room?.name ?? "No room"} · ${s.data.expected} on the list`} />
      <CheckInScreen session={s.data} initial={v.data} canOpen={c.canWrite} centreQ={c.q} />
    </>
  );
}
