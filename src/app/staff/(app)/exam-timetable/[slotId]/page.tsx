import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { SLOT_TONE } from "@/lib/b5";
import type { Slot } from "@/lib/types-b5";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { DataTable } from "@/components/ui/data-table";
import { TextLink } from "@/components/ui/nav-bits";
import { ConsoleLink, SlotActions } from "@/components/exams/timetable";

export const metadata: Metadata = { title: "Sitting" };

/** One sitting: centres, seats given, publish, move or cancel (B24), the consoles. */
export default async function SlotPage({ params, searchParams }: PageProps<"/staff/exam-timetable/[slotId]">) {
  const { slotId } = await params;
  const sp = await searchParams;
  const r = await apiGet<Slot>(`/cbt/slots/${slotId}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the sitting" />;
  const s = r.data;
  const kind = s.kind === "SPECIAL" ? "Special sitting · " : s.kind === "MAKEUP" ? "Make-up sitting · " : "";
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href="/staff/exam-timetable">← Exam timetable</TextLink>
        <PageHeader title={`${s.course.code} · ${s.label}`} subtitle={`${kind}${s.exam.mode === "CBT" ? "CBT at centres" : "Paper at centres"} · ${s.durationMinutes} minutes · late sign-in until ${s.lateUntilLabel ?? "30 minutes after the start"}`} actions={<Badge tone={SLOT_TONE[s.status]}>{s.status === "DRAFT" ? "Draft" : s.status === "PUBLISHED" ? `Published${s.publishedByName ? ` by ${s.publishedByName}` : ""}` : "Cancelled"}</Badge>} />
      </div>
      {typeof sp.done === "string" ? <Banner tone="success" title={sp.done} /> : null}
      {s.status === "DRAFT" ? <Banner tone="info" title="Not published yet">Students are not told until you publish. Publishing re-reads the class list and the fees, tells students their exam (seat to follow) and asks each coordinator to give seats.</Banner> : null}
      <SlotActions slot={s} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Candidates", s.candidates],
          ["Seated", s.seated],
          ["Not eligible", s.notEligible],
          ["Submitted", s.submitted],
        ].map(([k, v]) => (
          <div key={k as string} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{Number(v).toLocaleString("en-NG")}</span>
          </div>
        ))}
      </div>
      <DataTable
        caption="Centres"
        rows={s.centres ?? []}
        rowKey={(c) => c.centre.id}
        columns={[
          { header: "Centre", cell: (c) => <span className="font-semibold">{c.centre.name}</span> },
          { header: "Candidates", cell: (c) => c.candidates.toLocaleString("en-NG"), numeric: true },
          { header: "Seated", cell: (c) => `${c.seated} of ${c.candidates}` },
          { header: "Seats", cell: (c) => (c.seatsConfirmed ? <Badge tone="success">Confirmed · slips sent</Badge> : <Badge tone="warning">Waiting for the coordinator</Badge>) },
          { header: "Rooms", cell: (c) => (c.sittings.length ? c.sittings.map((x) => x.room).join(", ") : "—") },
        ]}
        rowAction={(c) => (c.sittings[0] ? <ConsoleLink id={c.sittings[0].id} label="Console" /> : null)}
      />
    </>
  );
}
