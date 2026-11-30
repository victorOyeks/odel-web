import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { CentreSlotRow } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { CentreSwitcher, myCentres } from "@/components/staff-b2/centre-switcher";
import { activeRole } from "@/components/staff-b2/reg-tabs";

export const metadata: Metadata = { title: "Exam seats" };

const TONE = { NEEDS_SEATS: "warning", SEATS_GIVEN: "success", RUNNING: "info", ENDED: "neutral" } as const;

/** CO-01 the coordinator's sittings at her centre: seats to give, given, on now, ended. */
export default async function ExamSeatsPage({ searchParams }: PageProps<"/staff/exam-seats">) {
  const sp = await searchParams;
  const centreId = typeof sp.centreId === "string" ? sp.centreId : "";
  // A coordinator of several centres sees them all (Both) or picks one; the API answers one centre at a time (default: her first).
  const my = await myCentres(await activeRole());
  const ids = centreId ? [centreId] : my.length > 1 ? my.map((c) => c.id) : [""];
  const rs = await Promise.all(ids.map((id) => apiGet<{ items: CentreSlotRow[] }>(`/cbt/centre/slots${id ? `?centreId=${id}` : ""}`).then(expectSession)));
  const r = rs.find((x) => !x.ok) ?? rs[0];
  if (!r.ok) return <LoadFailed result={r} what="your centre's exams" />;
  const items = rs.flatMap((x) => (x.ok ? x.data.items : [])).sort((a, b) => (a.slot.startsAt ?? "").localeCompare(b.slot.startsAt ?? "") || a.centre.name.localeCompare(b.centre.name));
  const need = items.filter((i) => i.state === "NEEDS_SEATS").length;
  const several = ids.length > 1;
  const centre = several ? my.map((c) => c.name.replace(/\s+study centre$/i, "")).join(" and ") : (items[0]?.centre.name ?? my.find((c) => c.id === centreId)?.name ?? "Your centre");
  return (
    <>
      <PageHeader title="Exam seats" subtitle={`${centre} · ${need ? `${need} sitting${need === 1 ? "" : "s"} need seats` : "every sitting has its seats"}`} />
      <CentreSwitcher centres={my} active={centreId} href={(id) => `/staff/exam-seats${id ? `?centreId=${id}` : ""}`} />
      {items.length ? (
        <DataTable
          caption="Sittings at your centre"
          rows={items}
          rowKey={(i) => `${i.slot.id}-${i.centre.id}`}
          columns={[
            {
              header: "When",
              cell: (i) => (
                <Link href={`/staff/exam-seats/${i.slot.id}/${i.centre.id}`} className="font-semibold text-ink hover:underline">
                  {i.slot.label}
                </Link>
              ),
            },
            ...(several ? [{ header: "Centre", cell: (i: CentreSlotRow) => i.centre.name.replace(/\s+Study Centre$/, "") }] : []),
            { header: "Exam", cell: (i) => <span><span className="font-mono">{i.slot.course.code}</span> · {i.slot.exam.mode === "CBT" ? "CBT" : "Paper"}</span> },
            { header: "Candidates", cell: (i) => i.candidates.toLocaleString("en-NG"), numeric: true },
            { header: "Seated", cell: (i) => `${i.seated} of ${i.candidates - i.notEligible}` },
            { header: "Not eligible", cell: (i) => (i.notEligible ? String(i.notEligible) : "—") },
            { header: "Status", cell: (i) => <Badge tone={TONE[i.state]}>{i.label}</Badge> },
          ]}
          rowAction={(i) => (
            <Link href={`/staff/exam-seats/${i.slot.id}/${i.centre.id}`} className="inline-flex min-h-12 items-center px-2 text-label text-brand hover:underline md:min-h-0">
              {i.state === "NEEDS_SEATS" ? "Give seats" : "Open"}
            </Link>
          )}
        />
      ) : (
        <EmptyCard title="No exams at your centre yet" icon="event_seat">
          When the exams unit publishes a sitting at your centre, it shows here and you are emailed to give seats.
        </EmptyCard>
      )}
    </>
  );
}
