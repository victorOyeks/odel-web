import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { CentreSlotRow } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";

export const metadata: Metadata = { title: "Exam seats" };

const TONE = { NEEDS_SEATS: "warning", SEATS_GIVEN: "success", RUNNING: "info", ENDED: "neutral" } as const;

/** CO-01 the coordinator's sittings at her centre: seats to give, given, on now, ended. */
export default async function ExamSeatsPage({ searchParams }: PageProps<"/staff/exam-seats">) {
  const sp = await searchParams;
  const centreId = typeof sp.centreId === "string" ? sp.centreId : "";
  const r = await apiGet<{ items: CentreSlotRow[] }>(`/cbt/centre/slots${centreId ? `?centreId=${centreId}` : ""}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="your centre's exams" />;
  const items = r.data.items;
  const need = items.filter((i) => i.state === "NEEDS_SEATS").length;
  const centre = items[0]?.centre.name ?? "Your centre";
  return (
    <>
      <PageHeader title="Exam seats" subtitle={`${centre} · ${need ? `${need} sitting${need === 1 ? "" : "s"} need seats` : "every sitting has its seats"}`} />
      {items.length ? (
        <DataTable
          caption="Sittings at your centre"
          rows={items}
          rowKey={(i) => i.slot.id}
          columns={[
            {
              header: "When",
              cell: (i) => (
                <Link href={`/staff/exam-seats/${i.slot.id}/${i.centre.id}`} className="font-semibold text-ink hover:underline">
                  {i.slot.label}
                </Link>
              ),
            },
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
