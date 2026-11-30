import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Attendance } from "@/lib/types-b7";
import { CentreLoadFailed, centreContext, withCentre } from "@/components/centre/context";
import { Register } from "@/components/centre/register";
import { PageHeader } from "@/components/shell/page-header";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Attendance" };

/** CD-06 the register (CD-06b offline, CD-06d not marked, CD-06e paper exam); CD-05d once saved or past, with corrections. */
export default async function SessionRegister({ params, searchParams }: PageProps<"/staff/centre/sessions/[sessionId]">) {
  const [{ sessionId }, sp] = await Promise.all([params, searchParams]);
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const res = await apiGet<Attendance>(`/centre/sessions/${sessionId}/attendance`).then(expectSession);
  if (!res.ok) return <CentreLoadFailed result={res} what="the register" />;
  const s = res.data.session;
  const done = s.saved || s.when === "PAST";
  return (
    <>
      <TextLink href={withCentre(c, "/staff/centre/sessions")}>← In-person sessions</TextLink>
      <PageHeader
        title={done ? `Attendance · ${s.title}` : s.kind === "PAPER_EXAM" ? `Mark attendance · ${s.title}` : `Mark attendance · ${s.title}`}
        subtitle={`${s.label} · ${s.room?.name ?? "No room"} · ${s.expected} expected${s.facilitator ? ` · ${s.facilitator}` : ""}${s.savedLabel ? ` · ${s.savedLabel}` : ""}`}
      />
      <Register key={s.id} initial={res.data} canWrite={c.canWrite} centreQ={c.q} />
    </>
  );
}
