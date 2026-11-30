import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MySessions } from "@/lib/types-b7";
import { StudentFrame } from "@/components/student/home";
import { StudentCheckIn } from "@/components/centre/student-check-in";

export const metadata: Metadata = { title: "Check in" };

/** CI-01 … CI-04 tutorial check-in on the phone. Signed out (CI-04): sign in first, then back here with the scanned code. */
export default async function CheckInPage({ searchParams }: PageProps<"/check-in">) {
  const sp = await searchParams;
  const s = await requireStudent();
  const r = await apiGet<MySessions>("/centre/me/sessions");
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="home" title="Check in">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">Check in</h1>
        <p className="text-body text-ink-2">{s.profile.centre.name}</p>
      </div>
      <StudentCheckIn sessions={r.ok ? r.data.items : []} token={typeof sp.t === "string" ? sp.t : null} />
    </StudentFrame>
  );
}
